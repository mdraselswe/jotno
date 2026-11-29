import { describe, expect, it } from "vitest";
import { paidRows } from "./ledger";
import { couponDiscount, couponInputError, couponProblem, normalCode } from "./coupon";

const policy = { maxBps: 5_000, maxDays: 90, maxUses: 500 };
const now = new Date("2026-12-01T10:00:00Z");
const good = {
  providerId: "v1",
  ownerId: null,
  active: true,
  expiresAt: new Date("2026-12-10T00:00:00Z"),
  maxUses: 5,
  uses: 0,
};
const ctx = { now, ownerId: "o1", providerId: "v1", usePoints: false, followUpPrice: false };

describe("couponDiscount", () => {
  it("takes an amount or a percent off", () => {
    expect(couponDiscount(40_000, 4_000, { kind: "amount", value: 5_000 }, policy)).toBe(5_000);
    expect(couponDiscount(40_000, 4_000, { kind: "percent", value: 2_500 }, policy)).toBe(10_000);
  });
  it("never more than half the fee", () => {
    expect(couponDiscount(40_000, 4_000, { kind: "amount", value: 30_000 }, policy)).toBe(20_000);
    expect(couponDiscount(40_000, 4_000, { kind: "percent", value: 9_000 }, policy)).toBe(20_000);
  });
  it("never more than the vet's share: Jotno's commission on the full fee stays whole", () => {
    expect(couponDiscount(10_000, 6_000, { kind: "amount", value: 5_000 }, policy)).toBe(4_000);
  });
  it("Jotno keeps its full commission; the vet's share pays for the discount", () => {
    const fee = 40_000;
    const commission = 4_000;
    const off = couponDiscount(fee, commission, { kind: "percent", value: 2_000 }, policy);
    const rows = paidRows({
      fee: fee - off,
      commission,
      providerId: "v1",
      paymentId: "p",
      refId: "c",
      availableAt: now,
      memo: "consult",
    });
    expect(rows.find((r) => r.kind === "commission")?.amount).toBe(4_000);
    expect(rows.find((r) => r.kind === "vet_payable")?.amount).toBe(fee - off - commission);
    expect(rows.find((r) => r.kind === "charge")?.amount).toBe(fee - off);
  });
});

describe("couponProblem", () => {
  it("accepts a good coupon", () => {
    expect(couponProblem(good, ctx)).toBeNull();
  });
  it("refuses another vet's, an expired, a used-up or an inactive coupon", () => {
    expect(couponProblem(null, ctx)).toBe("notFound");
    expect(couponProblem({ ...good, providerId: "v2" }, ctx)).toBe("notFound");
    expect(couponProblem({ ...good, active: false }, ctx)).toBe("notFound");
    expect(couponProblem({ ...good, expiresAt: now }, ctx)).toBe("expired");
    expect(couponProblem({ ...good, uses: 5 }, ctx)).toBe("usedUp");
  });
  it("a coupon for one owner is only theirs", () => {
    expect(couponProblem({ ...good, ownerId: "o2" }, ctx)).toBe("notYours");
    expect(couponProblem({ ...good, ownerId: "o1" }, ctx)).toBeNull();
  });
  it("doesn't add to points or a follow-up's lower price", () => {
    expect(couponProblem(good, { ...ctx, usePoints: true })).toBe("noStack");
    expect(couponProblem(good, { ...ctx, followUpPrice: true })).toBe("noStack");
  });
});

describe("couponInputError", () => {
  const ok = { code: "EID50", kind: "percent" as const, value: 2_000, days: 14, maxUses: 10 };
  it("accepts a fair coupon", () => {
    expect(couponInputError(ok, 40_000, policy)).toBeNull();
  });
  it("checks the code, the size, the days and the uses", () => {
    expect(couponInputError({ ...ok, code: "a b" }, 40_000, policy)).toBe("code");
    expect(couponInputError({ ...ok, value: 6_000 }, 40_000, policy)).toBe("percent");
    expect(couponInputError({ ...ok, kind: "amount", value: 25_000 }, 40_000, policy)).toBe("value");
    expect(couponInputError({ ...ok, days: 0 }, 40_000, policy)).toBe("days");
    expect(couponInputError({ ...ok, maxUses: 0 }, 40_000, policy)).toBe("uses");
  });
  it("tidies typed codes", () => {
    expect(normalCode(" eid 50 ")).toBe("EID50");
  });
});
