/**
 * Whether one more order may use a shop coupon (pure; the server counts and
 * locks, see server/coupon-use.ts).
 *
 * - `used`: paid and cash-on-delivery orders (coupons.used).
 * - `held`: orders still waiting for payment. They count against the limits
 *   too, so a code can't be over-sold while payments are open; an unpaid
 *   order gives its use back when it is cancelled or its payment expires.
 * - `mine`: this account's held and used orders with the code.
 */
export interface CouponLimits {
  maxUses: number | null;
  used: number;
  /** Orders one account may use the code on; null = no limit. */
  perUserLimit: number | null;
}

export type CouponUseProblem = "usedUp" | "mine";

export function couponUseProblem(
  c: CouponLimits,
  counts: { held: number; mine: number },
): CouponUseProblem | null {
  if (c.maxUses !== null && c.used + counts.held >= c.maxUses) return "usedUp";
  if (c.perUserLimit !== null && counts.mine >= c.perUserLimit) return "mine";
  return null;
}
