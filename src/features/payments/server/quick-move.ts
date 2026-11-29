import "server-only";
import { and, eq, inArray, isNotNull, sql, TransactionRollbackError } from "drizzle-orm";
import { business } from "@/config";
import { chatPath, quickRequestPath, ROUTES } from "@/config/routes";
import { notify, notifyAdmins } from "@/features/notifications/server";
import { chatCommissionBps, givePointsBack } from "@/features/referrals/server";
import { translator } from "@/i18n";
import { db, schema } from "@/infrastructure/db";
import { audit } from "@/infrastructure/db/helpers";
import { localeHref } from "@/lib/locale-href";
import { commissionFor } from "../ledger";
import { transferMoney, transferRows } from "../transfer";
import { refundPayment, type PaymentRow } from "./payments";
import { availableVet, refundChatMoney, type BeginTransfer } from "./transfer";

const C = schema.consults;
const P = schema.payments;
const Q = schema.quickRequests;
const V = schema.providers;

/** Cash the owner paid for a quick-help question (after points). */
export const quickCash = (q: { fee: number; pointsUsed: number }) => q.fee - q.pointsUsed * 100;

/**
 * Paid, nobody has taken it, and the owner has waited long enough (or it
 * already became a credit): what they paid may go toward a full chat.
 */
const quickMovable = and(
  isNotNull(Q.paymentId),
  sql`(${Q.status} = 'credited' or (${Q.status} = 'open' and ${Q.openedAt} <= now() - make_interval(mins => ${business.quick.convertMinutes})))`,
);

/**
 * Owner: puts an unanswered quick-help question's money toward a full chat
 * with a vet online now (that vet's full fee; only the rest is paid). The
 * question stays open until the chat starts, so a vet who answers first wins
 * and the extra goes back.
 */
export async function beginQuickMove(input: {
  requestId: string;
  ownerId: string;
  toProviderId: string;
  locale: string;
  pay: (amount: number, refId: string, vetName: string) => Promise<string>;
}): Promise<BeginTransfer> {
  const [q] = await db()
    .select()
    .from(Q)
    .where(and(eq(Q.id, input.requestId), eq(Q.ownerId, input.ownerId), quickMovable))
    .limit(1);
  if (!q) return { ok: false, error: "quick.moveTooLate" };
  const vet = await availableVet(input.toProviderId, q.ownerId, null);
  if (!vet) return { ok: false, error: "switch.vetGone" };

  const paid = quickCash(q);
  const { due } = transferMoney(paid, vet.fee);
  // An earlier pick left unpaid is dropped (only one can win anyway: see finishQuickMove).
  await db()
    .update(C)
    .set({ status: "cancelled" })
    .where(and(eq(C.fromQuick, q.id), eq(C.status, "pending_payment")));
  const commission = commissionFor(vet.fee, await chatCommissionBps(q.ownerId, vet.profileId));
  const [n] = await db()
    .insert(C)
    .values({
      ownerId: q.ownerId,
      providerId: vet.id,
      patientId: q.patientId,
      fee: vet.fee,
      commission,
      summary: q.summary,
      fromQuick: q.id,
    })
    .returning({ id: C.id });
  if (!n) return { ok: false, error: "common.genericError" };
  if (due === 0) {
    const done = await finishQuickMove(n.id, null, input.locale);
    return done ? { ok: true, consultId: n.id, payUrl: null } : { ok: false, error: "quick.moveTooLate" };
  }
  return { ok: true, consultId: n.id, payUrl: await input.pay(due, n.id, vet.name) };
}

/**
 * Starts the full chat, exactly once: the question is claimed only if still
 * nobody took it (one conditional update), and in the same transaction its
 * payment moves to the chat and the ledger rows are written (nothing was in
 * the ledger yet). Returns false when it can't happen any more; a difference
 * already paid then goes back.
 */
export async function finishQuickMove(
  newId: string,
  duePayment: PaymentRow | null,
  locale: string,
): Promise<boolean> {
  const now = new Date();
  const closes = new Date(now.getTime() + business.consult.openHours * 3_600_000);
  const result = await db()
    .transaction(async (tx) => {
      const [n] = await tx
        .update(C)
        .set({ status: "active", openedAt: now, closesAt: closes })
        .where(and(eq(C.id, newId), eq(C.status, "pending_payment"), isNotNull(C.fromQuick)))
        .returning();
      if (!n?.fromQuick) return null;
      const [q] = await tx
        .update(Q)
        .set({ status: "used", consultId: n.id })
        .where(and(eq(Q.id, n.fromQuick), inArray(Q.status, ["open", "credited"]), isNotNull(Q.paymentId)))
        .returning();
      // A vet answered first, or the owner took the money back or spent the credit.
      if (!q?.paymentId) tx.rollback();
      if (!q?.paymentId) return null;
      const [pay] = await tx
        .select({
          p: P,
          back: sql<number>`coalesce((select sum(r.amount) from payments r where r.refund_of = ${P.id} and r.status in ('refund_due', 'refunded')), 0)::int`,
        })
        .from(P)
        .where(and(eq(P.id, q.paymentId), eq(P.status, "paid")))
        .limit(1);
      const paid = quickCash(q);
      const held = pay ? pay.p.amount - Number(pay.back) : 0;
      if (!pay || held !== paid) throw new Error(`quick ${q.id}: money held ${held} ≠ paid ${paid}`);
      await tx.update(P).set({ movedTo: n.id }).where(eq(P.id, pay.p.id));
      if (duePayment) await tx.update(P).set({ movedTo: n.id }).where(eq(P.id, duePayment.id));
      const { back } = transferMoney(paid, n.fee);
      await tx.insert(schema.ledgerEntries).values(
        transferRows({
          from: null,
          paid,
          to: {
            fee: n.fee,
            commission: n.commission,
            providerId: n.providerId,
            paymentId: pay.p.id,
            refId: n.id,
            availableAt: closes,
          },
          duePaymentId: duePayment?.id ?? null,
          memo: "quick help became a full chat",
        }),
      );
      // The owner's photos go with the question (dated when they asked).
      if (q.photos.length > 0)
        await tx.insert(schema.messages).values(
          q.photos.map((imagePath) => ({
            consultId: n.id,
            senderId: q.ownerId,
            imagePath,
            createdAt: q.createdAt,
          })),
        );
      await tx.insert(schema.messages).values({ consultId: n.id, senderId: null, body: "system:fromQuick" });
      await tx
        .update(V)
        .set({ consultCount: sql`${V.consultCount} + 1` })
        .where(eq(V.id, n.providerId));
      return { n, q, back, spentOn: pay.p.refId };
    })
    .catch(async (e: unknown) => {
      if (!(e instanceof TransactionRollbackError)) {
        console.error("finishQuickMove", newId, e);
        await notifyAdmins("consult.transferError", {
          title: "A quick-help question couldn't become a full chat",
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
      // A vet answered first (or the money went back): the extra goes back too.
      await refundPayment(duePayment, "transfer_failed");
      const [c] = await db()
        .select({ ownerId: C.ownerId, fromQuick: C.fromQuick })
        .from(C)
        .where(eq(C.id, newId))
        .limit(1);
      if (c) {
        const t = translator(locale);
        await notify(c.ownerId, "consult.switchFailed", {
          title: t("quick.moveFailedTitle"),
          body: t("quick.moveFailedBody"),
          url: localeHref(locale, c.fromQuick ? quickRequestPath(c.fromQuick) : ROUTES.quick),
          tag: `consult-${newId}`,
        });
      }
    }
    return false;
  }

  const { n, q, back, spentOn } = result;
  if (back > 0) await refundChatMoney(n.id, back, "transfer_rest");
  // Points spent on the question go back; the vet's full fee was paid in cash.
  await givePointsBack(q.ownerId, "quick", spentOn);
  await audit(q.ownerId, "quick.toChat", "consult", n.id, {
    from: q.id,
    toVet: n.providerId,
    back,
    due: duePayment?.amount ?? 0,
  });
  const [vet] = await db()
    .select({ profileId: V.profileId, name: V.displayName, locale: schema.profiles.locale })
    .from(V)
    .innerJoin(schema.profiles, eq(schema.profiles.id, V.profileId))
    .where(eq(V.id, n.providerId))
    .limit(1);
  if (vet) {
    const t = translator(vet.locale);
    await notify(vet.profileId, "consult.new", {
      title: t("quick.pushChatNewTitle"),
      body: n.summary.slice(0, 120),
      url: localeHref(vet.locale, chatPath(n.id)),
      tag: `consult-${n.id}`,
    });
  }
  const t = translator(locale);
  await notify(q.ownerId, "consult.opened", {
    title: t("switch.pushOwnerTitle", { name: vet?.name ?? "" }),
    body: back > 0 ? t("switch.pushBack", { amount: back / 100 }) : t("switch.pushNoBack"),
    url: localeHref(locale, chatPath(n.id)),
    tag: `consult-${n.id}`,
  });
  return true;
}
