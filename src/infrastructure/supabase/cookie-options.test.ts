import { describe, expect, it } from "vitest";
import { sessionCookieOptions } from "./cookie-options";

describe("sessionCookieOptions", () => {
  it("is Secure on the live https site", () => {
    expect(sessionCookieOptions(true, "https://jotnocare.com")).toEqual({ secure: true });
  });

  it("is not Secure in development", () => {
    expect(sessionCookieOptions(false, "https://jotnocare.com")).toEqual({ secure: false });
  });

  it("is not Secure for a production build served over plain http (local e2e)", () => {
    expect(sessionCookieOptions(true, "http://localhost:3000")).toEqual({ secure: false });
  });
});
