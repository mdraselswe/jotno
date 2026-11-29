/**
 * A vet's own coupon, as plain functions (no database), so the money is
 * unit-tested. Amounts are integer poisha; a percent is basis points.
 *
 * Jotno's commission is always worked out on the vet's full fee, so the whole
 * discount comes out of the vet's share: Jotno never earns less because of a
 * coupon. A coupon takes at most half the fee, never more than the vet's
 * share, and doesn't add to points or a follow-up's lower price.
 */
export type CouponKind = "amount" | "percent";

export interface CouponPolicy {
  /** Largest discount, as basis points of the fee (5000 = half). */
  maxBps: number;
  /** Longest a coupon may run, in days. */
  maxDays: number;
  maxUses: number;
}

export interface CouponRule {
  kind: CouponKind;
  /** Poisha off, or basis points off. */
  value: number;
}

/** What the coupon takes off this fee (0 when it can't). */
export function couponDiscount(
  fee: number,
  commission: number,
  coupon: CouponRule,
  policy: CouponPolicy,
): number {
  whole(fee);
  whole(commission);
  if (commission > fee) throw new Error("commission is more than the fee");
  const raw = coupon.kind === "amount" ? coupon.value : Math.floor((fee * coupon.value) / 10_000);
  const cap = Math.floor((fee * policy.maxBps) / 10_000);
  return Math.max(0, Math.min(raw, cap, fee - commission));
}

export type CouponProblem = "notFound" | "expired" | "usedUp" | "notYours" | "noStack";

export interface CouponState {
  providerId: string;
  /** Only this owner may use it (null: anyone). */
  ownerId: string | null;
  active: boolean;
  expiresAt: Date;
  maxUses: number;
  uses: number;
}

/** Why this owner can't use the coupon on this chat, or null when they can. */
export function couponProblem(
  c: CouponState | null,
  ctx: { now: Date; ownerId: string; providerId: string; usePoints: boolean; followUpPrice: boolean },
): CouponProblem | null {
  if (!c || c.providerId !== ctx.providerId || !c.active) return "notFound";
  if (c.expiresAt <= ctx.now) return "expired";
  if (c.uses >= c.maxUses) return "usedUp";
  if (c.ownerId !== null && c.ownerId !== ctx.ownerId) return "notYours";
  // One saving at a time: not with points or a follow-up's lower price.
  if (ctx.usePoints || ctx.followUpPrice) return "noStack";
  return null;
}

export type CouponInputError = "code" | "value" | "percent" | "days" | "uses";

/** Checks a coupon the vet is making. */
export function couponInputError(
  input: { code: string; kind: CouponKind; value: number; days: number; maxUses: number },
  vetFee: number,
  policy: CouponPolicy,
): CouponInputError | null {
  if (!/^[A-Z0-9]{3,16}$/.test(input.code)) return "code";
  if (!Number.isInteger(input.value) || input.value <= 0) return "value";
  if (input.kind === "percent" && input.value > policy.maxBps) return "percent";
  if (input.kind === "amount" && input.value > Math.floor((vetFee * policy.maxBps) / 10_000)) return "value";
  if (!Number.isInteger(input.days) || input.days < 1 || input.days > policy.maxDays) return "days";
  if (!Number.isInteger(input.maxUses) || input.maxUses < 1 || input.maxUses > policy.maxUses) return "uses";
  return null;
}

/** Codes are typed by people: trim, upper-case, no spaces. */
export const normalCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, "");

function whole(value: number) {
  if (!Number.isInteger(value) || value < 0)
    throw new Error(`Amount must be whole, non-negative poisha: ${value}`);
}
