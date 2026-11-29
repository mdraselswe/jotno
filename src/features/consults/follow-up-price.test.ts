import { describe, expect, it } from "vitest";
import {
  daysLeft,
  followUpCommission,
  followUpFeeRange,
  followUpQuote,
  followUpSettingsError,
  followUpUntil,
  offerFor,
  type FollowUpPolicy,
  type OfferState,
} from "./follow-up-price";

const policy: FollowUpPolicy = {
  minShareBps: 3_000,
  minFee: 10_000,
  minDays: 3,
  maxDays: 30,
  defaultDays: 7,
  minCommission: 2_000,
  rxGraceDays: 3,
};
const DAY = 86_400_000;
const ended = new Date("2026-11-20T10:00:00Z");
const at = (days: number) => new Date(ended.getTime() + days * DAY);

describe("followUpFeeRange", () => {
  it("is 30% of the chat fee, at least ৳100, at most the chat fee", () => {
    expect(followUpFeeRange(50_000, policy)).toEqual({ min: 15_000, max: 50_000 });
    expect(followUpFeeRange(20_000, policy)).toEqual({ min: 10_000, max: 20_000 });
  });

  it("rounds the minimum up to whole taka", () => {
    expect(followUpFeeRange(55_555, policy).min).toBe(16_700);
  });
});

describe("followUpSettingsError", () => {
  it("accepts no lower price, or one inside the range", () => {
    expect(followUpSettingsError({ fee: null, days: 7 }, 50_000, policy)).toBeNull();
    expect(followUpSettingsError({ fee: 20_000, days: 7 }, 50_000, policy)).toBeNull();
  });

  it("refuses free or too cheap, more than the chat fee, and days out of range", () => {
    expect(followUpSettingsError({ fee: 0, days: 7 }, 50_000, policy)).toBe("followup.err.feeLow");
    expect(followUpSettingsError({ fee: 14_900, days: 7 }, 50_000, policy)).toBe("followup.err.feeLow");
    expect(followUpSettingsError({ fee: 60_000, days: 7 }, 50_000, policy)).toBe("followup.err.feeHigh");
    expect(followUpSettingsError({ fee: 20_000, days: 2 }, 50_000, policy)).toBe("followup.err.days");
    expect(followUpSettingsError({ fee: 20_000, days: 31 }, 50_000, policy)).toBe("followup.err.days");
  });
});

describe("offerFor", () => {
  it("locks the vet's price and days", () => {
    expect(offerFor({ consultFee: 50_000, followUpFee: 20_000, followUpDays: 7 }, policy)).toEqual({
      fee: 20_000,
      days: 7,
    });
  });

  it("gives none when the vet has no lower price", () => {
    expect(offerFor({ consultFee: 50_000, followUpFee: null, followUpDays: 7 }, policy)).toBeNull();
  });

  it("pulls old settings back inside today's limits (the vet lowered the chat fee since)", () => {
    expect(offerFor({ consultFee: 30_000, followUpFee: 40_000, followUpDays: 60 }, policy)).toEqual({
      fee: 30_000,
      days: 30,
    });
    expect(offerFor({ consultFee: 50_000, followUpFee: 5_000, followUpDays: 1 }, policy)).toEqual({
      fee: 15_000,
      days: 3,
    });
  });
});

const offer: OfferState = { closedAt: ended, offerFee: 20_000, offerDays: 7, rx: null };

describe("followUpUntil", () => {
  it("is the vet's days after the chat ended", () => {
    expect(followUpUntil(offer, policy)).toEqual(at(7));
  });

  it("waits for a later check-again day from the prescription, plus grace", () => {
    const rx = { writtenAt: ended, followUpDays: 14 };
    expect(followUpUntil({ ...offer, rx }, policy)).toEqual(at(17));
  });

  it("never goes past the longest window", () => {
    const rx = { writtenAt: ended, followUpDays: 60 };
    expect(followUpUntil({ ...offer, rx }, policy)).toEqual(at(30));
  });

  it("has none without an offer or before the chat ends", () => {
    expect(followUpUntil({ ...offer, offerFee: null, offerDays: null }, policy)).toBeNull();
    expect(followUpUntil({ ...offer, closedAt: null }, policy)).toBeNull();
  });
});

describe("followUpQuote", () => {
  it("is the lower price inside the window", () => {
    expect(followUpQuote({ ...offer, discountUsed: false }, 50_000, at(5), policy)).toEqual({
      fee: 20_000,
      discounted: true,
      until: at(7),
    });
  });

  it("is the full fee after the window, or once the lower price was used", () => {
    const full = { fee: 50_000, discounted: false, until: null };
    expect(followUpQuote({ ...offer, discountUsed: false }, 50_000, at(8), policy)).toEqual(full);
    expect(followUpQuote({ ...offer, discountUsed: true }, 50_000, at(2), policy)).toEqual(full);
  });

  it("never charges more than the vet's current fee", () => {
    expect(followUpQuote({ ...offer, discountUsed: false }, 15_000, at(1), policy).fee).toBe(15_000);
  });
});

describe("followUpCommission", () => {
  it("is the usual commission when that's above the minimum", () => {
    expect(followUpCommission(30_000, 3_000, policy)).toBe(3_000);
  });

  it("is at least ৳20, never more than the fee", () => {
    expect(followUpCommission(15_000, 1_500, policy)).toBe(2_000);
    expect(followUpCommission(15_000, 750, policy)).toBe(2_000);
    expect(followUpCommission(1_000, 100, policy)).toBe(1_000);
  });
});

describe("daysLeft", () => {
  it("counts whole days, 0 once over", () => {
    expect(daysLeft(at(7), at(2))).toBe(5);
    expect(daysLeft(at(7), new Date(at(7).getTime() - 3_600_000))).toBe(1);
    expect(daysLeft(at(7), at(8))).toBe(0);
  });
});
