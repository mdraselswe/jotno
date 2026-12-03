import { describe, expect, it } from "vitest";
import { maskEmail, maskPhone } from "./mask-contact";

describe("mask contact", () => {
  it("keeps the first letter and the domain of an email", () => {
    expect(maskEmail("rasel@gmail.com")).toBe("r***@gmail.com");
    expect(maskEmail("@x.com")).toBe("***");
    expect(maskEmail(null)).toBeNull();
  });

  it("keeps the ends of a phone number", () => {
    expect(maskPhone("01712345678")).toBe("01*******78");
    expect(maskPhone("123")).toBe("***");
    expect(maskPhone(null)).toBeNull();
  });
});
