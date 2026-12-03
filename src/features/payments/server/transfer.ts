import "server-only";
import { and, eq, inArray, isNull, ne, or, sql, TransactionRollbackError } from "drizzle-orm";
import { business, site } from "@/config";
import { publicEnv } from "@/config/env";
import { chatPath, ROUTES } from "@/config/routes";
import { notify, notifyAdmins } from "@/features/notifications/server";
import { onlineSql } from "@/features/providers/server";
import { chatCommissionBps, givePointsBack } from "@/features/referrals/server";
import { translator, type MessageKey } from "@/i18n";
import { db, schema } from "@/infrastructure/db";
import { audit } from "@/infrastructure/db/helpers";
import { payments as gateway, usesGateway } from "@/infrastructure/payments";
import { localeHref } from "@/lib/locale-href";
import { commissionFor } from "../ledger";
import { refundPlan, transferMoney, transferRows } from "../transfer";
import { releaseCoupon } from "./coupons";
import { refundPayment, type PaymentRow } from "./payments";

const C = schema.consults;
const P = schema.payments;
const V = schema.providers;
type Consult = typeof C.$inferSelect;
type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
type Exec = ReturnType<typeof db> | Tx;

/** Cash the owner has in a chat: its fee less the points they spent and a vet's code. */
export const paidCash = (c: Pick<Consult, "fee" | "pointsUsed" | "discount">) =>
  c.fee - c.pointsUsed * 100 - c.discount;

/** No call is live in the chat (a call may be the vet's answer). */
const noActiveCall = sql`not exists (select 1 from calls k where k.consult_id = ${C.id} and k.status = 'active')`;

/** The chat is waiting for its first reply and nobody is talking: the only time it may move. */
const movable = and(eq(C.status, "active"), eq(C.kind, "full"), isNull(C.firstReplyAt), noActiveCall);

/**
 * A move waiting for the owner to pay the difference: the old chat's
 * automatic refund waits for it (a while, or as long as an admin is checking
 * the trx id).
 */
export const transferPendingSql = sql<boolean>`exists (
  select 1 from consults n where n.transferred_from = ${C.id} and n.status = 'pending_payment'
  and (n.created_at > now() - make_interval(mins => ${business.consult.transferHoldMinutes})
    or exists (select 1 from payments q where q.purpose = 'consult' and q.ref_id = n.id and q.status = 'review'))
)`;

/** The payments that pay for a chat now, with what each still holds. */
async function fundsOf(exec: Exec, consultId: string): Promise<{ payment: PaymentRow; left: number }[]> {
  const rows = await exec
    .select({
      p: P,
      back: sql<number>`coalesce((select sum(r.amount) from payments r where r.refund_of = ${P.id} and r.status in ('refund_due', 'refunded')), 0)::int`,
    })
    .from(P)
    .where(
      and(
        eq(P.status, "paid"),
        isNull(P.refundOf),
        or(
          eq(P.movedTo, consultId),
          and(isNull(P.movedTo), eq(P.purpose, "consult"), eq(P.refId, consultId)),
        ),
      ),
    );
  return rows.map((r) => ({ payment: r.p, left: r.p.amount - Number(r.back) }));
}

/**
 * Gives part of a payment back (a chat moved to a cheaper vet, or a moved
 * chat refunded). Through the gateway when it took the money; otherwise an
 * admin sends it from /admin/payments (a "refund due" row for that part).
 */
async function refundPart(source: PaymentRow, amount: number, consultId: string, reason: string) {
  const base = {
    userId: source.userId,
    purpose: "consult" as const,
    refId: consultId,
    amount,
    gateway: source.gateway,
    payerPhone: source.payerPhone,
    refundOf: source.id,
    note: reason,
  };
  if (source.gateway !== "manual" && source.gateway !== "cod" && usesGateway() && source.gatewayTxId) {
    try {
      const result = await gateway().refund({ gatewayTxId: source.gatewayTxId, amount, reason });
      if (!result.ok) throw new Error("gateway refund refused");
      await db()
        .insert(P)
        .values({ ...base, status: "refunded", refundedAt: new Date() });
      return;
    } catch {
      // The gateway said no: an admin sends it by hand instead.
    }
  }
  const [row] = await db()
    .insert(P)
    .values({ ...base, status: "refund_due" })
    .returning({ id: P.id });
  await notifyAdmins("payment.refund_due", {
    title: "Refund to send",
    body: `${reason} · ৳${amount / 100}`,
    url: ROUTES.adminPayments,
    tag: `refund-${row?.id ?? source.id}`,
  });
}

/**
 * Gives back `amount` of what pays for a chat, from its payments (largest
 * first). A payment given back whole is marked refunded (or refund due), as
 * before; a part becomes its own refund row.
 */
export async function refundChatMoney(
  consultId: string,
  amount: number,
  reason: string,
): Promise<{ ok: boolean; reference?: string }> {
  const funds = await fundsOf(db(), consultId);
  const plan = refundPlan(
    funds.map((f) => ({ id: f.payment.id, left: f.left })),
    Math.min(
      amount,
      funds.reduce((n, f) => n + f.left, 0),
    ),
  );
  let result: { ok: boolean; reference?: string } = { ok: true };
  for (const part of plan) {
    const f = funds.find((x) => x.payment.id === part.id);
    if (!f) continue;
    if (part.amount === f.payment.amount) result = await refundPayment(f.payment, reason);
    else await refundPart(f.payment, part.amount, consultId, reason);
  }
  return result;
}

export interface SwitchChoice {
  id: string;
  displayName: string;
  slug: string;
  clinicName: string | null;
  photoPath: string | null;
  fee: number;
  rating: number | null;
  ratingCount: number;
  /** The first vet suggested them. */
  suggested: boolean;
}

/** Vets online now who could take the chat (not its vet, not the owner). */
export async function switchCandidates(input: {
  ownerId: string;
  exceptProviderId?: string;
  suggested?: readonly string[];
}): Promise<SwitchChoice[]> {
  const rows = await db()
    .select({
      id: V.id,
      displayName: V.displayName,
      slug: V.slug,
      clinicName: V.clinicName,
      photoPath: sql<
        string | null
      >`coalesce(${V.photoPath}, (select avatar_path from profiles vp where vp.id = ${V.profileId}))`,
      fee: V.consultFee,
      ratingSum: V.ratingSum,
      ratingCount: V.ratingCount,
    })
    .from(V)
    .where(
      and(
        eq(V.status, "verified"),
        publicEnv.NEXT_PUBLIC_DEMO ? undefined : eq(V.isDemo, false),
        input.exceptProviderId ? ne(V.id, input.exceptProviderId) : undefined,
        ne(V.profileId, input.ownerId),
        onlineSql,
      ),
    )
    .limit(40);
  const suggested = input.suggested ?? [];
  return rows.map((r) => ({
    id: r.id,
    displayName: r.displayName,
    slug: r.slug,
    clinicName: r.clinicName,
    photoPath: r.photoPath,
    fee: r.fee,
    rating: r.ratingCount > 0 ? Math.round((r.ratingSum / r.ratingCount) * 10) / 10 : null,
    ratingCount: r.ratingCount,
    suggested: suggested.includes(r.id),
  }));
}

/** A verified vet online now who may take an owner's chat (not the owner, not `exceptProviderId`). */
export async function availableVet(providerId: string, ownerId: string, exceptProviderId: string | null) {
  const [vet] = await db()
    .select({ id: V.id, fee: V.consultFee, profileId: V.profileId, name: V.displayName })
    .from(V)
    .where(
      and(
        eq(V.id, providerId),
        eq(V.status, "verified"),
        publicEnv.NEXT_PUBLIC_DEMO ? undefined : eq(V.isDemo, false),
        exceptProviderId ? ne(V.id, exceptProviderId) : undefined,
        ne(V.profileId, ownerId),
        onlineSql,
      ),
    )
    .limit(1);
  return vet ?? null;
}

export type BeginTransfer =
  | { ok: true; consultId: string; payUrl: null }
  | { ok: true; consultId: string; payUrl: string }
  | { ok: false; error: MessageKey };

/**
 * Starts moving a chat that has had no reply to another vet chosen by the
 * owner (or by the owner's consent, `by: "auto"`). The new vet's full fee
 * applies; with a difference to pay the new chat waits for that payment and
 * the old one stays as it is until then.
 */
export async function beginTransfer(input: {
  consultId: string;
  toProviderId: string;
  by: "owner" | "auto";
  locale: string;
  pay: (amount: number, refId: string, vetName: string) => Promise<string>;
}): Promise<BeginTransfer> {
  const [o] = await db()
    .select()
    .from(C)
    .where(and(eq(C.id, input.consultId), movable))
    .limit(1);
  if (!o) return { ok: false, error: "switch.tooLate" };
  const vet = await availableVet(input.toProviderId, o.ownerId, o.providerId);
  if (!vet) return { ok: false, error: "switch.vetGone" };

  const paid = paidCash(o);
  const { due } = transferMoney(paid, vet.fee);
  if (input.by === "auto" && due > 0) return { ok: false, error: "switch.vetGone" };
  // An earlier switch left unpaid is dropped (only one can win anyway: see finishTransfer).
  await db()
    .update(C)
    .set({ status: "cancelled" })
    .where(and(eq(C.transferredFrom, o.id), eq(C.status, "pending_payment")));
  const commission = commissionFor(vet.fee, await chatCommissionBps(o.ownerId, vet.profileId));
  const [n] = await db()
    .insert(C)
    .values({
      ownerId: o.ownerId,
      providerId: vet.id,
      patientId: o.patientId,
      fee: vet.fee,
      commission,
      summary: o.summary,
      shareHistory: o.shareHistory,
      transferredFrom: o.id,
    })
    .returning({ id: C.id });
  if (!n) return { ok: false, error: "common.genericError" };
  if (due === 0) {
    const done = await finishTransfer(n.id, null, input.locale, input.by);
    return done ? { ok: true, consultId: n.id, payUrl: null } : { ok: false, error: "switch.tooLate" };
  }
  return { ok: true, consultId: n.id, payUrl: await input.pay(due, n.id, vet.name) };
}

/**
 * Finishes a move, exactly once: the old chat becomes "transferred" only if
 * it still has no reply and no live call (one conditional update), and in the
 * same transaction its money moves to the new chat and the ledger rows are
 * written (the old vet's share reversed, the new vet's written). Returns
 * false when it can't happen any more; a difference already paid then goes
 * back.
 */
export async function finishTransfer(
  newId: string,
  duePayment: PaymentRow | null,
  locale: string,
  by: "owner" | "auto" = "owner",
): Promise<boolean> {
  const now = new Date();
  const closes = new Date(now.getTime() + business.consult.openHours * 3_600_000);
  const result = await db()
    .transaction(async (tx) => {
      const [n] = await tx
        .update(C)
        // A fresh reply window for the new vet.
        .set({ status: "active", openedAt: now, closesAt: closes })
        .where(and(eq(C.id, newId), eq(C.status, "pending_payment"), sql`${C.transferredFrom} is not null`))
        .returning();
      if (!n?.transferredFrom) return null;
      const [o] = await tx
        .update(C)
        .set({
          status: "transferred",
          closedAt: now,
          closeReason: by === "auto" ? "auto_transfer" : "transfer",
        })
        .where(and(eq(C.id, n.transferredFrom), movable))
        .returning();
      // The vet answered (or called) first: nothing moves.
      if (!o) tx.rollback();
      if (!o) return null;
      const funds = await fundsOf(tx, o.id);
      const paid = paidCash(o);
      const held = funds.reduce((s, f) => s + f.left, 0);
      const first = funds[0]?.payment;
      if (!first || held !== paid) throw new Error(`chat ${o.id}: money held ${held} ≠ paid ${paid}`);
      await tx
        .update(P)
        .set({ movedTo: n.id })
        .where(
          inArray(
            P.id,
            funds.map((f) => f.payment.id),
          ),
        );
      if (duePayment) await tx.update(P).set({ movedTo: n.id }).where(eq(P.id, duePayment.id));
      const pointsOff = o.pointsUsed * 100;
      const { back } = transferMoney(paid, n.fee);
      await tx.insert(schema.ledgerEntries).values(
        transferRows({
          from: {
            fee: paid,
            commission: o.commission - pointsOff,
            providerId: o.providerId,
            paymentId: first.id,
            refId: o.id,
          },
          paid,
          to: {
            fee: n.fee,
            commission: n.commission,
            providerId: n.providerId,
            paymentId: first.id,
            refId: n.id,
            availableAt: closes,
          },
          duePaymentId: duePayment?.id ?? null,
          memo: "consult moved to another vet",
        }),
      );
      // What the owner wrote goes with the chat (never another vet's earlier chat).
      const theirs = await tx
        .select()
        .from(schema.messages)
        .where(and(eq(schema.messages.consultId, o.id), eq(schema.messages.senderId, o.ownerId)));
      if (theirs.length > 0)
        await tx.insert(schema.messages).values(
          theirs.map((m) => ({
            consultId: n.id,
            senderId: m.senderId,
            body: m.body,
            imagePath: m.imagePath,
            audioPath: m.audioPath,
            audioMs: m.audioMs,
            createdAt: m.createdAt,
          })),
        );
      await tx.insert(schema.messages).values([
        { consultId: o.id, senderId: null, body: "system:moved" },
        { consultId: n.id, senderId: null, body: "system:transferred" },
      ]);
      await tx.execute(
        sql`update calls set status = 'missed', ended_at = now(), end_reason = 'consult_closed' where consult_id = ${o.id} and status = 'ringing'`,
      );
      await tx
        .update(V)
        .set({ consultCount: sql`${V.consultCount} + 1` })
        .where(eq(V.id, n.providerId));
      await tx
        .update(V)
        .set({ consultCount: sql`greatest(0, ${V.consultCount} - 1)` })
        .where(eq(V.id, o.providerId));
      return { o, n, back, first };
    })
    .catch(async (e: unknown) => {
      // tx.rollback() ends the transaction by throwing. Anything else rolled it back too:
      // nothing moved, so it is handled the same way, and the team is told.
      if (!(e instanceof TransactionRollbackError)) {
        console.error("finishTransfer", newId, e);
        await notifyAdmins("consult.transferError", {
          title: "A chat couldn't move to another vet",
          body: e instanceof Error ? e.message.slice(0, 200) : "unknown error",
          url: ROUTES.adminConsults,
          tag: `transfer-${newId}`,
        });
      }
      return null;
    });

  if (!result) {
    await db()
      .update(C)
      .set({ status: "cancelled" })
      .where(and(eq(C.id, newId), eq(C.status, "pending_payment")));
    if (duePayment) {
      // The vet answered first (or the chat ended): the difference goes back.
      await refundPayment(duePayment, "transfer_failed");
      const [c] = await db()
        .select({ ownerId: C.ownerId, from: C.transferredFrom })
        .from(C)
        .where(eq(C.id, newId))
        .limit(1);
      if (c) {
        const t = translator(locale);
        await notify(c.ownerId, "consult.switchFailed", {
          title: t("switch.failedTitle"),
          body: t("switch.failedBody"),
          url: localeHref(locale, chatPath(c.from ?? newId)),
          tag: `consult-${newId}`,
        });
      }
    }
    return false;
  }

  const { o, n, back } = result;
  if (back > 0) {
    await refundChatMoney(n.id, back, "transfer_rest");
  }
  // Points spent on the old chat go back and its vet's code is let go (the new vet's full fee applies).
  await givePointsBack(o.ownerId, "consult", o.id);
  await releaseCoupon(o.couponId);
  await audit(by === "auto" ? null : o.ownerId, "consult.transfer", "consult", n.id, {
    from: o.id,
    fromVet: o.providerId,
    toVet: n.providerId,
    back,
    due: duePayment?.amount ?? 0,
  });
  await tellEveryone(o, n, back, by);
  return true;
}

async function tellEveryone(o: Consult, n: Consult, back: number, by: "owner" | "auto") {
  const people = await db()
    .select({ id: V.id, profileId: V.profileId, name: V.displayName, locale: schema.profiles.locale })
    .from(V)
    .innerJoin(schema.profiles, eq(schema.profiles.id, V.profileId))
    .where(inArray(V.id, [o.providerId, n.providerId]));
  const oldVet = people.find((p) => p.id === o.providerId);
  const newVet = people.find((p) => p.id === n.providerId);
  if (newVet) {
    const t = translator(newVet.locale);
    await notify(newVet.profileId, "consult.new", {
      title: t("switch.pushNewTitle"),
      body: n.summary.slice(0, 120),
      url: localeHref(newVet.locale, chatPath(n.id)),
      tag: `consult-${n.id}`,
    });
  }
  if (oldVet) {
    const t = translator(oldVet.locale);
    await notify(oldVet.profileId, "consult.moved", {
      title: t("switch.pushMovedTitle"),
      body: t("switch.pushMovedBody"),
      url: localeHref(oldVet.locale, chatPath(o.id)),
      tag: `consult-${o.id}`,
    });
  }
  const [owner] = await db()
    .select({ locale: schema.profiles.locale })
    .from(schema.profiles)
    .where(eq(schema.profiles.id, o.ownerId))
    .limit(1);
  const locale = owner?.locale ?? site.i18n.defaultLocale;
  const t = translator(locale);
  await notify(o.ownerId, "consult.opened", {
    title: t(by === "auto" ? "switch.pushAutoTitle" : "switch.pushOwnerTitle", {
      name: newVet?.name ?? "",
    }),
    body: back > 0 ? t("switch.pushBack", { amount: back / 100 }) : t("switch.pushNoBack"),
    url: localeHref(locale, chatPath(n.id)),
    tag: `consult-${n.id}`,
  });
}
