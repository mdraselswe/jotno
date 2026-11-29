import "server-only";
import { and, eq, isNull, lte, sql } from "drizzle-orm";
import { business } from "@/config";
import { adminConsultPath, chatPath, ROUTES } from "@/config/routes";
import { notify, notifyAdmins } from "@/features/notifications/server";
import { refundConsult } from "@/features/payments/server";
import { formatter, translator } from "@/i18n";
import { db, schema } from "@/infrastructure/db";
import { localeHref } from "@/lib/locale-href";
import { taka } from "@/lib/money";
import { followUpHref } from "../follow-up";
import { followUpUntil } from "../follow-up-price";
import { nudgeStep } from "../rules";

const C = schema.consults;

/**
 * Every few minutes (cron): refund chats the vet never answered in time, and
 * close chats whose time is over. Each step is idempotent.
 */
export async function runConsultJobs(): Promise<{
  nudged: number;
  refunded: number;
  closed: number;
  reminded: number;
}> {
  const window = business.consult.replyWindowMinutes;
  const nudged = await nudgeSilentVets(window);
  const silent = await db()
    .select({ id: C.id, providerId: C.providerId })
    .from(C)
    .where(
      and(
        eq(C.status, "active"),
        isNull(C.firstReplyAt),
        sql`${C.openedAt} <= now() - make_interval(mins => ${window})`,
        // Never refund in the middle of a call: it may become the reply when it ends.
        sql`not exists (select 1 from calls k where k.consult_id = ${C.id} and k.status = 'active')`,
      ),
    )
    .limit(50);
  let refunded = 0;
  for (const c of silent) {
    if (await refundConsult(c.id, "vet_no_reply", null)) {
      refunded += 1;
      await showOfflineAfterMiss(c.providerId);
    }
  }

  const over = await db()
    .update(C)
    .set({ status: "closed", closedAt: new Date(), closeReason: "time" })
    .where(and(eq(C.status, "active"), lte(C.closesAt, new Date()), sql`${C.firstReplyAt} is not null`))
    .returning({ id: C.id });
  if (over.length > 0) {
    await db()
      .insert(schema.messages)
      .values(over.map((c) => ({ consultId: c.id, senderId: null, body: "system:closed" })));
  }
  const reminded = await remindFollowUps();
  return { nudged, refunded, closed: over.length, reminded };
}

/**
 * Chats still waiting for the vet's first reply get pushed again: the vet at a
 * third and two thirds of the reply window, the admins at two thirds (so
 * someone can phone the vet). Each step goes out once, remembered in the
 * notifications table.
 */
async function nudgeSilentVets(window: number): Promise<number> {
  const rows = await db()
    .select({
      id: C.id,
      openedAt: C.openedAt,
      vetId: schema.providers.profileId,
      vetName: schema.providers.displayName,
      vetPhone: schema.profiles.phone,
      vetLocale: schema.profiles.locale,
      ownerName: sql<string | null>`(select full_name from profiles o where o.id = ${C.ownerId})`,
    })
    .from(C)
    .innerJoin(schema.providers, eq(schema.providers.id, C.providerId))
    .innerJoin(schema.profiles, eq(schema.profiles.id, schema.providers.profileId))
    .where(
      and(
        eq(C.status, "active"),
        isNull(C.firstReplyAt),
        // Already on a call with the owner: no "owner waiting" reminders.
        sql`not exists (select 1 from calls k where k.consult_id = ${C.id} and k.status = 'active')`,
      ),
    )
    .limit(100);
  const now = new Date();
  let nudged = 0;
  for (const r of rows) {
    if (!r.openedAt) continue;
    const step = nudgeStep(r.openedAt, now, window);
    if (step === 0) continue;
    const [sent] = await db()
      .select({ id: schema.notifications.id })
      .from(schema.notifications)
      .where(
        and(
          eq(schema.notifications.userId, r.vetId),
          eq(schema.notifications.kind, "consult.nudge"),
          sql`${schema.notifications.data}->>'consultId' = ${r.id}`,
          sql`${schema.notifications.data}->>'step' = ${String(step)}`,
        ),
      )
      .limit(1);
    if (sent) continue;
    const left = Math.max(1, Math.ceil((r.openedAt.getTime() + window * 60_000 - now.getTime()) / 60_000));
    const t = translator(r.vetLocale);
    await notify(
      r.vetId,
      "consult.nudge",
      {
        title: t("consult.nudgeTitle", { name: r.ownerName ?? t("consult.nudgeSomeone") }),
        body: t("consult.nudgeBody", { n: left }),
        url: localeHref(r.vetLocale, chatPath(r.id)),
        tag: `consult-${r.id}`,
      },
      { consultId: r.id, step },
    );
    if (step === 2) {
      await notifyAdmins("consult.late", {
        title: "Vet hasn't replied",
        body: `${r.vetName}${r.vetPhone ? ` · ${r.vetPhone}` : ""} · ${left} min left before refund`,
        url: adminConsultPath(r.id),
        tag: `late-${r.id}`,
      });
    }
    nudged += 1;
  }
  return nudged;
}

const DAY = 86_400_000;

/**
 * Reminders to owners about a follow-up, each sent once per chat: on the day
 * the prescription said to check again, and the day before the vet's lower
 * follow-up price ends. Nothing is sent once a follow-up is booked or when the
 * vet is no longer verified.
 */
async function remindFollowUps(): Promise<number> {
  const V = schema.providers;
  const O = schema.profiles;
  const X = schema.prescriptions;
  const P = schema.patients;
  const noFollowUp = sql`not exists (select 1 from consults f where f.follow_up_of = ${C.id} and f.status in ('pending_payment', 'active', 'closed'))`;
  const who = {
    id: C.id,
    ownerId: C.ownerId,
    locale: O.locale,
    vetSlug: V.slug,
    vetName: V.displayName,
    vetFee: V.consultFee,
    pet: P.name,
  };
  let sent = 0;

  const due = await db()
    .select(who)
    .from(C)
    .innerJoin(X, eq(X.consultId, C.id))
    .innerJoin(V, eq(V.id, C.providerId))
    .innerJoin(O, eq(O.id, C.ownerId))
    .leftJoin(P, eq(P.id, C.patientId))
    .where(
      and(
        eq(C.status, "closed"),
        isNull(C.followUpRemindedAt),
        eq(V.status, "verified"),
        sql`${X.followUpDays} is not null`,
        sql`${X.updatedAt} + make_interval(days => ${X.followUpDays}) <= now()`,
        // A missed day (cron down for long) isn't sent late.
        sql`${X.updatedAt} + make_interval(days => ${X.followUpDays} + ${business.consult.followUp.rxGraceDays}) > now()`,
        noFollowUp,
      ),
    )
    .limit(100);
  for (const r of due) {
    const [claimed] = await db()
      .update(C)
      .set({ followUpRemindedAt: new Date() })
      .where(and(eq(C.id, r.id), isNull(C.followUpRemindedAt)))
      .returning({ id: C.id });
    if (!claimed) continue;
    const t = translator(r.locale);
    await notify(
      r.ownerId,
      "consult.followUpDue",
      {
        title: t("followup.nDueTitle", { pet: r.pet ?? t("followup.badge") }),
        body: t("followup.nDueBody", { name: r.vetName }),
        url: followUpHref(r.locale, r.vetSlug, r.id),
        tag: `followup-${r.id}`,
      },
      { consultId: r.id },
    );
    sent += 1;
  }

  const { maxDays } = business.consult.followUp;
  const offers = await db()
    .select({
      ...who,
      closedAt: C.closedAt,
      offerFee: C.offerFee,
      offerDays: C.offerDays,
      rxAt: X.updatedAt,
      rxDays: X.followUpDays,
    })
    .from(C)
    .innerJoin(V, eq(V.id, C.providerId))
    .innerJoin(O, eq(O.id, C.ownerId))
    .leftJoin(P, eq(P.id, C.patientId))
    .leftJoin(X, eq(X.consultId, C.id))
    .where(
      and(
        eq(C.status, "closed"),
        isNull(C.offerRemindedAt),
        sql`${C.offerFee} is not null`,
        sql`${C.closedAt} > now() - make_interval(days => ${maxDays})`,
        eq(V.status, "verified"),
        noFollowUp,
      ),
    )
    .limit(200);
  const now = Date.now();
  for (const r of offers) {
    const until = followUpUntil(
      {
        closedAt: r.closedAt,
        offerFee: r.offerFee,
        offerDays: r.offerDays,
        rx: r.rxAt ? { writtenAt: r.rxAt, followUpDays: r.rxDays } : null,
      },
      business.consult.followUp,
    );
    if (!until || r.offerFee === null) continue;
    const left = until.getTime() - now;
    if (left <= 0 || left > DAY) continue;
    const [claimed] = await db()
      .update(C)
      .set({ offerRemindedAt: new Date() })
      .where(and(eq(C.id, r.id), isNull(C.offerRemindedAt)))
      .returning({ id: C.id });
    if (!claimed) continue;
    const t = translator(r.locale);
    const fmt = formatter(r.locale);
    await notify(
      r.ownerId,
      "consult.offerEnds",
      {
        title: t("followup.nEndsTitle"),
        body: t("followup.nEndsBody", {
          name: r.vetName,
          fee: taka(fmt, Math.min(r.offerFee, r.vetFee)),
          date: fmt.date(until, { dateStyle: "medium", timeStyle: "short" }),
        }),
        url: followUpHref(r.locale, r.vetSlug, r.id),
        tag: `followup-${r.id}`,
      },
      { consultId: r.id },
    );
    sent += 1;
  }
  return sent;
}

/**
 * A chat went unanswered: show the vet offline for a while so owners don't
 * book someone who isn't there (not a penalty: nothing else changes). The
 * vet is told and can switch "available now" back on.
 */
async function showOfflineAfterMiss(providerId: string) {
  const V = schema.providers;
  const [vet] = await db()
    .update(V)
    .set({
      availableNow: false,
      availableUntil: null,
      busyUntil: new Date(Date.now() + business.busyMinutes * 60_000),
    })
    .where(eq(V.id, providerId))
    .returning({ profileId: V.profileId });
  if (!vet) return;
  const [who] = await db()
    .select({ locale: schema.profiles.locale })
    .from(schema.profiles)
    .where(eq(schema.profiles.id, vet.profileId))
    .limit(1);
  const locale = who?.locale ?? "bn";
  const t = translator(locale);
  await notify(vet.profileId, "vet.missed", {
    title: t("vetui.busy.missedTitle"),
    body: t("vetui.busy.missedBody"),
    url: localeHref(locale, ROUTES.dashboard),
    tag: `missed-${providerId}`,
  });
}
