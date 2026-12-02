"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { business } from "@/config";
import { chatPath } from "@/config/routes";
import { actionViewer } from "@/features/auth/server";
import { notify } from "@/features/notifications/server";
import {
  beginPayment,
  beginQuickMove,
  beginTransfer,
  refundConsult,
  switchCandidates,
  transferPendingSql,
} from "@/features/payments/server";
import { translator } from "@/i18n";
import { db, schema } from "@/infrastructure/db";
import { audit, rateLimit } from "@/infrastructure/db/helpers";
import { localeHref } from "@/lib/locale-href";
import { mayHandOff, maySwitch, nextWait } from "../rules";
import { participant } from "./participant";
import type { ConsultResult } from "./actions";

const C = schema.consults;
const uuid = z.uuid();

/**
 * Vet: "I can't take this now", before any reply. The owner is told at once
 * and chooses another vet (the money moves) or a refund; the vet shows busy
 * for an hour so new chats don't come to them. Never a penalty.
 */
export async function handOff(locale: string, consultId: string, suggest: string[]): Promise<ConsultResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  const p = await participant(consultId, viewer.id);
  if (!p || p.role !== "vet" || !mayHandOff(p.c)) return { ok: false, error: "switch.tooLate" };
  if (!(await rateLimit(`handoff:${viewer.id}`, 20, 3600))) return { ok: false, error: "common.tooMany" };
  // Suggestions only from vets who could take it now.
  const online = await switchCandidates({ ownerId: p.c.ownerId, exceptProviderId: p.c.providerId });
  const picks = [...new Set(suggest)].filter((id) => online.some((v) => v.id === id)).slice(0, 3);
  const [done] = await db()
    .update(C)
    .set({ handoffAt: new Date(), handoffTo: picks })
    .where(and(eq(C.id, consultId), eq(C.status, "active"), isNull(C.firstReplyAt), isNull(C.handoffAt)))
    .returning({ id: C.id });
  if (!done) return { ok: false, error: "switch.tooLate" };
  await db()
    .update(schema.providers)
    .set({
      availableNow: false,
      availableUntil: null,
      busyUntil: new Date(Date.now() + business.busyMinutes * 60_000),
    })
    .where(eq(schema.providers.id, p.c.providerId));
  await db().insert(schema.messages).values({ consultId, senderId: null, body: "system:handoff" });
  const [owner] = await db()
    .select({ locale: schema.profiles.locale })
    .from(schema.profiles)
    .where(eq(schema.profiles.id, p.c.ownerId))
    .limit(1);
  const ownerLocale = owner?.locale ?? locale;
  const t = translator(ownerLocale);
  await notify(p.c.ownerId, "consult.handoff", {
    title: t("switch.handoffPushTitle", { name: p.vetName }),
    body: t("switch.handoffPushBody"),
    url: localeHref(ownerLocale, chatPath(consultId)),
    tag: `consult-${consultId}`,
  });
  await audit(viewer.id, "consult.handoff", "consult", consultId, { suggested: picks.length });
  revalidatePath(localeHref(locale, chatPath(consultId)));
  return { ok: true };
}

/** Owner: move the chat to another vet who is online now (the new vet's fee; only the difference is paid). */
export async function switchVet(
  locale: string,
  consultId: string,
  providerId: string,
): Promise<ConsultResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  if (!uuid.safeParse(providerId).success) return { ok: false, error: "common.notAllowed" };
  const p = await participant(consultId, viewer.id);
  if (!p || p.role !== "owner") return { ok: false, error: "common.notAllowed" };
  if (!maySwitch(p.c, new Date(), business.consult.switchAfterMinutes))
    return { ok: false, error: "switch.tooLate" };
  if (!(await rateLimit(`switch:${viewer.id}`, 10, 3600))) return { ok: false, error: "common.tooMany" };
  const r = await beginTransfer({
    consultId,
    toProviderId: providerId,
    by: "owner",
    locale,
    pay: (amount, refId, vetName) =>
      beginPayment({
        userId: viewer.id,
        purpose: "consult",
        refId,
        amount,
        productName: `Jotno chat consult: ${vetName} (difference)`,
        customer: {
          name: viewer.fullName ?? "Jotno user",
          email: viewer.email ?? "noreply@jotnocare.com",
          phone: viewer.phone ?? "01700000000",
        },
        locale,
      }),
  });
  if (!r.ok) return r;
  redirect((r.payUrl ?? localeHref(locale, chatPath(r.consultId))) as never);
}

/**
 * Owner: a quick-help question nobody has taken: put what was paid toward a
 * full chat with a vet online now (that vet's fee; only the rest is paid).
 */
export async function quickToChat(
  locale: string,
  requestId: string,
  providerId: string,
): Promise<ConsultResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  if (!uuid.safeParse(requestId).success || !uuid.safeParse(providerId).success)
    return { ok: false, error: "common.notAllowed" };
  if (!(await rateLimit(`switch:${viewer.id}`, 10, 3600))) return { ok: false, error: "common.tooMany" };
  const r = await beginQuickMove({
    requestId,
    ownerId: viewer.id,
    toProviderId: providerId,
    locale,
    pay: (amount, refId, vetName) =>
      beginPayment({
        userId: viewer.id,
        purpose: "consult",
        refId,
        amount,
        productName: `Jotno chat consult: ${vetName} (after quick help)`,
        customer: {
          name: viewer.fullName ?? "Jotno user",
          email: viewer.email ?? "noreply@jotnocare.com",
          phone: viewer.phone ?? "01700000000",
        },
        locale,
      }),
  });
  if (!r.ok) return r;
  redirect((r.payUrl ?? localeHref(locale, chatPath(r.consultId))) as never);
}

/** Owner: no reply (or the vet can't): take all the money back now instead of waiting. */
export async function refundNow(locale: string, consultId: string): Promise<ConsultResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  const p = await participant(consultId, viewer.id);
  if (!p || p.role !== "owner") return { ok: false, error: "common.notAllowed" };
  if (!maySwitch(p.c, new Date(), business.consult.switchAfterMinutes))
    return { ok: false, error: "switch.tooLate" };
  // Not while a call is on (it may be the answer) or a switch is being paid for.
  const [busy] = await db()
    .select({ id: C.id })
    .from(C)
    .where(
      and(
        eq(C.id, consultId),
        sql`(exists (select 1 from calls k where k.consult_id = ${C.id} and k.status = 'active') or ${transferPendingSql})`,
      ),
    )
    .limit(1);
  if (busy) return { ok: false, error: "switch.tooLate" };
  const done = await refundConsult(consultId, p.c.handoffAt ? "vet_handoff" : "owner_switch", viewer.id);
  if (!done) return { ok: false, error: "switch.tooLate" };
  revalidatePath(localeHref(locale, chatPath(consultId)));
  return { ok: true };
}

/**
 * Owner, no reply yet: "I'll wait longer for this vet". The automatic refund
 * moves an hour later (never past the cap), the vet is told the owner is still
 * waiting, and the owner can still switch or take the money back any time.
 */
export async function waitLonger(locale: string, consultId: string): Promise<ConsultResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  const p = await participant(consultId, viewer.id);
  if (!p || p.role !== "owner") return { ok: false, error: "common.notAllowed" };
  if (!(await rateLimit(`wait-longer:${viewer.id}`, 10, 3600))) return { ok: false, error: "common.tooMany" };
  const until = nextWait(p.c, new Date(), business.consult);
  if (!until) return { ok: false, error: "switch.waitMaxed" };
  const [done] = await db()
    .update(C)
    .set({ refundAfter: until })
    .where(
      and(
        eq(C.id, consultId),
        eq(C.status, "active"),
        isNull(C.firstReplyAt),
        isNull(C.handoffAt),
        // Unchanged since it was read: two taps never add two hours by mistake.
        p.c.refundAfter ? eq(C.refundAfter, p.c.refundAfter) : isNull(C.refundAfter),
      ),
    )
    .returning({ id: C.id });
  if (!done) return { ok: false, error: "switch.tooLate" };
  await db().insert(schema.messages).values({ consultId, senderId: null, body: "system:waitLonger" });
  const [vet] = await db()
    .select({ locale: schema.profiles.locale })
    .from(schema.profiles)
    .where(eq(schema.profiles.id, p.vetProfileId))
    .limit(1);
  const vetLocale = vet?.locale ?? locale;
  const t = translator(vetLocale);
  await notify(p.vetProfileId, "consult.waiting", {
    title: t("switch.waitPushTitle"),
    body: t("switch.waitPushBody"),
    url: localeHref(vetLocale, chatPath(consultId)),
    tag: `consult-${consultId}`,
  });
  await audit(viewer.id, "consult.waitLonger", "consult", consultId, { until: until.toISOString() });
  revalidatePath(localeHref(locale, chatPath(consultId)));
  return { ok: true };
}
