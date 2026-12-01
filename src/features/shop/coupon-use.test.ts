import { describe, expect, it } from "vitest";
import { couponUseProblem } from "./coupon-use";

const code = { maxUses: 10, used: 0, perUserLimit: 1 };

describe("couponUseProblem", () => {
  it("allows a first use", () => {
    expect(couponUseProblem(code, { held: 0, mine: 0 })).toBeNull();
  });

  it("counts orders waiting for payment against max uses", () => {
    expect(couponUseProblem({ ...code, used: 7 }, { held: 2, mine: 0 })).toBeNull();
    expect(couponUseProblem({ ...code, used: 7 }, { held: 3, mine: 0 })).toBe("usedUp");
    expect(couponUseProblem({ ...code, used: 10 }, { held: 0, mine: 0 })).toBe("usedUp");
  });

  it("enforces the per-customer limit", () => {
    expect(couponUseProblem(code, { held: 0, mine: 1 })).toBe("mine");
    expect(couponUseProblem({ ...code, perUserLimit: 3 }, { held: 0, mine: 2 })).toBeNull();
    expect(couponUseProblem({ ...code, perUserLimit: 3 }, { held: 0, mine: 3 })).toBe("mine");
  });

  it("has no limit where null", () => {
    expect(
      couponUseProblem({ maxUses: null, used: 5000, perUserLimit: null }, { held: 99, mine: 40 }),
    ).toBeNull();
  });

  it("reports used up before the customer's own limit", () => {
    expect(couponUseProblem({ ...code, used: 10 }, { held: 0, mine: 1 })).toBe("usedUp");
  });
});
