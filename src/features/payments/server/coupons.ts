import "server-only";
import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import { business } from "@/config";
import type { MessageKey } from "@/i18n";
import { db, schema } from "@/infrastructure/db";
import { couponDiscount, couponProblem, normalCode, type CouponProblem } from "../coupon";

const K = schema.vetCoupons;
const C = schema.consults;

export type VetCouponRow = typeof K.$inferSelect;

const PROBLEM: Record<CouponProblem, MessageKey> = {
  notFound: "coupon.notFound",
  expired: "coupon.expired",
  usedUp: "coupon.usedUp",
  notYours: "coupon.notYours",
  noStack: "coupon.noStack",
};

export type CouponQuote =
  { ok: true; couponId: string; code: string; discount: number } | { ok: false; error: MessageKey };

/**
 * What a vet's code takes off this chat for this owner, or why it can't be
 * used. Checks only; `reserveCoupon` holds a use when the chat is booked.
 */
export async function quoteCoupon(input: {
  providerId: string;
  ownerId: string;
  code: string;
  fee: number;
  commission: number;
  usePoints: boolean;
  followUpPrice: boolean;
}): Promise<CouponQuote> {
  if (!business.vetCoupon.enabled) return { ok: false, error: "coupon.notFound" };
  const code = normalCode(input.code);
  if (!/^[A-Z0-9]{3,16}$/.test(code)) return { ok: false, error: "coupon.notFound" };
  const [c] = await db()
    .select()
    .from(K)
    .where(and(eq(K.providerId, input.providerId), eq(K.code, code)))
    .limit(1);
  const problem = couponProblem(c ?? null, {
    now: new Date(),
    ownerId: input.ownerId,
    providerId: input.providerId,
    usePoints: input.usePoints,
    followUpPrice: input.followUpPrice,
  });
  if (problem || !c) return { ok: false, error: PROBLEM[problem ?? "notFound"] };
  const discount = couponDiscount(input.fee, input.commission, c, business.vetCoupon);
  if (discount <= 0) return { ok: false, error: "coupon.noDiscount" };
  return { ok: true, couponId: c.id, code: c.code, discount };
}

/** Holds one use of a code for a chat being booked (false: it just ran out or ended). */
export async function reserveCoupon(couponId: string): Promise<boolean> {
  const done = await db()
    .update(K)
    .set({ uses: sql`${K.uses} + 1` })
    .where(and(eq(K.id, couponId), eq(K.active, true), gt(K.expiresAt, new Date()), lt(K.uses, K.maxUses)))
    .returning({ id: K.id });
  return done.length > 0;
}

/**
 * A chat booked with a code was cancelled, refunded or moved to another
 * vet: the use goes back. Call it once, where that change happened.
 */
export async function releaseCoupon(couponId: string | null): Promise<void> {
  if (!couponId) return;
  await db()
    .update(K)
    .set({ uses: sql`greatest(0, ${K.uses} - 1)` })
    .where(eq(K.id, couponId));
}

/** A vet's codes, newest first, with the chats each one paid for. */
export async function vetCoupons(providerId: string) {
  return db()
    .select({
      c: K,
      ownerName: schema.profiles.fullName,
      paidChats: sql<number>`(select count(*) from consults x where x.coupon_id = ${K.id} and x.status in ('active', 'closed'))::int`,
    })
    .from(K)
    .leftJoin(schema.profiles, eq(schema.profiles.id, K.ownerId))
    .where(eq(K.providerId, providerId))
    .orderBy(desc(K.createdAt))
    .limit(50);
}

/** Owners who chatted with this vet (a code may be for one of them only). */
export async function vetPastOwners(providerId: string) {
  return db()
    .selectDistinctOn([C.ownerId], { id: C.ownerId, name: schema.profiles.fullName })
    .from(C)
    .innerJoin(schema.profiles, eq(schema.profiles.id, C.ownerId))
    .where(and(eq(C.providerId, providerId), sql`${C.status} in ('active', 'closed')`))
    .orderBy(C.ownerId)
    .limit(100);
}
