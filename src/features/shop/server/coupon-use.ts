import "server-only";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/infrastructure/db";
import { couponUseProblem, type CouponUseProblem } from "../coupon-use";

const C = schema.coupons;
const R = schema.couponRedemptions;

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
type Db = ReturnType<typeof db> | Tx;

/** Thrown inside the checkout transaction when the coupon can't be used (rolls the order back). */
export class CouponRefused extends Error {
  constructor(public problem: CouponUseProblem) {
    super(`coupon refused: ${problem}`);
  }
}

/** Orders waiting for payment with this code, and this account's held or used ones. */
async function couponCounts(q: Db, couponId: string, userId: string | null) {
  const [held] = await q
    .select({ n: count() })
    .from(R)
    .where(and(eq(R.couponId, couponId), eq(R.status, "held")));
  const [mine] = userId
    ? await q
        .select({ n: count() })
        .from(R)
        .where(and(eq(R.couponId, couponId), eq(R.userId, userId), inArray(R.status, ["held", "used"])))
    : [{ n: 0 }];
  return { held: Number(held?.n ?? 0), mine: Number(mine?.n ?? 0) };
}

/** Cart preview: why this account couldn't use the coupon now, or null. Checkout checks again. */
export async function couponProblemFor(
  coupon: { id: string; maxUses: number | null; used: number; perUserLimit: number | null },
  userId: string | null,
): Promise<CouponUseProblem | null> {
  return couponUseProblem(coupon, await couponCounts(db(), coupon.id, userId));
}

/**
 * Holds one use of the coupon for a new order, inside the checkout
 * transaction. The coupon row is locked first, so two checkouts can't both
 * take its last use. The use is counted (coupons.used) only once the order is
 * paid or placed as cash on delivery (confirmCouponUse).
 */
export async function holdCoupon(tx: Tx, couponId: string, userId: string, orderId: string) {
  const [c] = await tx
    .select({ maxUses: C.maxUses, used: C.used, perUserLimit: C.perUserLimit })
    .from(C)
    .where(eq(C.id, couponId))
    .for("update");
  if (!c) throw new CouponRefused("usedUp");
  const problem = couponUseProblem(c, await couponCounts(tx, couponId, userId));
  if (problem) throw new CouponRefused(problem);
  await tx.insert(R).values({ couponId, userId, orderId });
}

/** The order was paid or placed as cash on delivery: its held use now counts. */
export async function confirmCouponUse(orderId: string): Promise<void> {
  await db().transaction(async (tx) => {
    const [r] = await tx
      .update(R)
      .set({ status: "used", usedAt: new Date() })
      .where(and(eq(R.orderId, orderId), eq(R.status, "held")))
      .returning({ couponId: R.couponId });
    if (r)
      await tx
        .update(C)
        .set({ used: sql`${C.used} + 1` })
        .where(eq(C.id, r.couponId));
  });
}

/**
 * The order was cancelled or its payment expired: give its use back. Runs in
 * the cancelling transaction; a use that was already counted comes off
 * coupons.used.
 */
export async function releaseCouponUse(tx: Tx, orderId: string): Promise<void> {
  const [r] = await tx
    .select({ id: R.id, couponId: R.couponId, status: R.status })
    .from(R)
    .where(eq(R.orderId, orderId))
    .for("update");
  if (!r || r.status === "released") return;
  await tx.update(R).set({ status: "released", releasedAt: new Date() }).where(eq(R.id, r.id));
  if (r.status === "used")
    await tx
      .update(C)
      .set({ used: sql`greatest(0, ${C.used} - 1)` })
      .where(eq(C.id, r.couponId));
}
