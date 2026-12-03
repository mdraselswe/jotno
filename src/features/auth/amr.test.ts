import { describe, expect, it } from "vitest";
import { usedPassword } from "./amr";

describe("usedPassword", () => {
  it("spots a password sign-in in either amr shape", () => {
    expect(usedPassword([{ method: "password", timestamp: 1 }])).toBe(true);
    expect(usedPassword(["password"])).toBe(true);
    expect(
      usedPassword([
        { method: "otp", timestamp: 1 },
        { method: "password", timestamp: 2 },
      ]),
    ).toBe(true);
  });

  it("lets email codes and Google through", () => {
    expect(usedPassword([{ method: "otp", timestamp: 1 }])).toBe(false);
    expect(usedPassword([{ method: "oauth", timestamp: 1 }])).toBe(false);
    expect(usedPassword(undefined)).toBe(false);
    expect(usedPassword("password")).toBe(false);
  });
});
