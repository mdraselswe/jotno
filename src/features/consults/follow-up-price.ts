/**
 * What a follow-up chat costs. The vet sets a lower follow-up fee and how many
 * days it lasts after a chat ends; after that a follow-up costs the full fee.
 * Jotno's limits keep it from being free or a way round the platform fee
 * (docs/adr/0014). Money is integer poisha, times are UTC Dates.
 */
export interface FollowUpPolicy {
  /** The follow-up fee is at least this share of the vet's chat fee (basis points)… */
  minShareBps: number;
  /** …and never below this (poisha). */
  minFee: number;
  /** The days a vet may give, and the default for a new vet. */
  minDays: number;
  maxDays: number;
  defaultDays: number;
  /** Jotno keeps at least this from every follow-up (poisha). */
  minCommission: number;
  /** A prescription's "check again in N days" keeps the offer open N + this many days. */
  rxGraceDays: number;
}

const DAY = 86_400_000;
const TAKA = 100;

/** The lowest and highest follow-up fee for a vet whose chat fee is `consultFee`. */
export function followUpFeeRange(consultFee: number, policy: FollowUpPolicy): { min: number; max: number } {
  const share = Math.ceil((consultFee * policy.minShareBps) / 10_000);
  // Whole taka, so the number on screen is the number charged.
  const min = Math.ceil(Math.max(policy.minFee, share) / TAKA) * TAKA;
  return { min: Math.min(min, consultFee), max: consultFee };
}

export type FollowUpSettingsError = "followup.err.feeLow" | "followup.err.feeHigh" | "followup.err.days";

/** What's wrong with a vet's follow-up settings (null fee: no lower follow-up price). */
export function followUpSettingsError(
  s: { fee: number | null; days: number },
  consultFee: number,
  policy: FollowUpPolicy,
): FollowUpSettingsError | null {
  if (s.fee === null) return null;
  const { min, max } = followUpFeeRange(consultFee, policy);
  if (!Number.isInteger(s.fee) || s.fee < min) return "followup.err.feeLow";
  if (s.fee > max) return "followup.err.feeHigh";
  if (!Number.isInteger(s.days) || s.days < policy.minDays || s.days > policy.maxDays)
    return "followup.err.days";
  return null;
}

/**
 * The offer a new chat carries (locked when it's booked, so a later change of
 * the vet's settings doesn't change what the owner was promised). Null when the
 * vet gives no lower price. Values out of today's limits are pulled back in.
 */
export function offerFor(
  vet: { consultFee: number; followUpFee: number | null; followUpDays: number },
  policy: FollowUpPolicy,
): { fee: number; days: number } | null {
  if (vet.followUpFee === null) return null;
  const { min, max } = followUpFeeRange(vet.consultFee, policy);
  return {
    fee: Math.min(max, Math.max(min, vet.followUpFee)),
    days: Math.min(policy.maxDays, Math.max(policy.minDays, vet.followUpDays)),
  };
}

/** The chat's offer and prescription, for working out until when the lower price holds. */
export interface OfferState {
  closedAt: Date | null;
  offerFee: number | null;
  offerDays: number | null;
  rx: { writtenAt: Date; followUpDays: number | null } | null;
}

/**
 * The last moment the lower follow-up price holds: the vet's days after the
 * chat ended, or longer when the vet's prescription asks to check again later
 * (that day plus a few days' grace), never past the longest window.
 */
export function followUpUntil(s: OfferState, policy: FollowUpPolicy): Date | null {
  if (!s.closedAt || s.offerFee === null || s.offerDays === null) return null;
  const ended = s.closedAt.getTime();
  const base = ended + s.offerDays * DAY;
  const rxEnd = s.rx?.followUpDays
    ? s.rx.writtenAt.getTime() + (s.rx.followUpDays + policy.rxGraceDays) * DAY
    : 0;
  return new Date(Math.min(Math.max(base, rxEnd), ended + policy.maxDays * DAY));
}

export interface FollowUpQuote {
  fee: number;
  /** The lower follow-up price (no points, Jotno's minimum applies). */
  discounted: boolean;
  /** Until when the lower price holds (discounted only). */
  until: Date | null;
}

/**
 * What a follow-up of this chat costs now. The lower price is used once per
 * chat (`discountUsed`: a lower-price follow-up of it is paid or waiting for
 * payment); a refunded or cancelled one gives it back.
 */
export function followUpQuote(
  s: OfferState & { discountUsed: boolean },
  vetFee: number,
  now: Date,
  policy: FollowUpPolicy,
): FollowUpQuote {
  const until = followUpUntil(s, policy);
  if (s.offerFee !== null && until && now <= until && !s.discountUsed)
    return { fee: Math.min(s.offerFee, vetFee), discounted: true, until };
  return { fee: vetFee, discounted: false, until: null };
}

/**
 * Jotno's share of a follow-up: the usual commission on its fee (`usual`, from
 * `commissionFor`), but at least the minimum, never more than the fee.
 */
export function followUpCommission(fee: number, usual: number, policy: FollowUpPolicy): number {
  return Math.min(fee, Math.max(usual, policy.minCommission));
}

/** Whole days left until `until` (1 on the last day, 0 once it's over). */
export function daysLeft(until: Date, now: Date): number {
  return Math.max(0, Math.ceil((until.getTime() - now.getTime()) / DAY));
}
