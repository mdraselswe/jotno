import { describe, expect, it } from "vitest";
import { isSignupRefused, justCreated } from "./demo-signup";

describe("demo sign-up guard", () => {
  const now = Date.parse("2026-12-03T12:00:00Z");

  it("treats an account made seconds ago as new", () => {
    expect(justCreated("2026-12-03T11:59:50Z", now)).toBe(true);
  });

  it("lets an account from earlier sign in", () => {
    expect(justCreated("2026-12-03T11:50:00Z", now)).toBe(false);
    expect(justCreated("2026-11-26T08:00:00Z", now)).toBe(false);
  });

  it("errs on the side of new when the date is missing or unreadable", () => {
    expect(justCreated(undefined, now)).toBe(true);
    expect(justCreated("not a date", now)).toBe(true);
  });

  it("spots Supabase refusing a code for an unknown address", () => {
    expect(isSignupRefused({ code: "otp_disabled", message: "Signups not allowed for otp" })).toBe(true);
    expect(isSignupRefused({ message: "Signups not allowed for this instance" })).toBe(true);
    expect(isSignupRefused({ code: "over_email_send_rate_limit", message: "rate limit" })).toBe(false);
    expect(isSignupRefused(null)).toBe(false);
  });
});
