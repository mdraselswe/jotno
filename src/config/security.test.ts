import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, cspHeader, CSP_REPORT_ONLY } from "./security";

const directive = (policy: string, name: string) =>
  policy
    .split("; ")
    .find((d) => d.startsWith(`${name} `))
    ?.slice(name.length + 1)
    .split(" ");

describe("contentSecurityPolicy", () => {
  const policy = contentSecurityPolicy({ supabaseUrl: "https://abc.supabase.co" });

  it("lets the page reach Supabase over https and Realtime over wss", () => {
    expect(directive(policy, "connect-src")).toEqual([
      "'self'",
      "https://abc.supabase.co",
      "wss://abc.supabase.co",
    ]);
  });

  it("loads images and voice messages from Supabase storage", () => {
    expect(directive(policy, "img-src")).toContain("https://abc.supabase.co");
    expect(directive(policy, "media-src")).toContain("https://abc.supabase.co");
  });

  it("uses ws:// for a local http Supabase", () => {
    const local = contentSecurityPolicy({ supabaseUrl: "http://127.0.0.1:54321" });
    expect(directive(local, "connect-src")).toContain("ws://127.0.0.1:54321");
  });

  it("adds the Sentry host only when a DSN is set", () => {
    expect(policy).not.toContain("sentry");
    const withSentry = contentSecurityPolicy({
      supabaseUrl: "https://abc.supabase.co",
      sentryDsn: "https://key@o1.ingest.sentry.io/2",
    });
    expect(directive(withSentry, "connect-src")).toContain("https://o1.ingest.sentry.io");
  });

  it("ignores a malformed Sentry DSN", () => {
    const bad = contentSecurityPolicy({ supabaseUrl: "https://abc.supabase.co", sentryDsn: "not a url" });
    expect(directive(bad, "connect-src")).toEqual([
      "'self'",
      "https://abc.supabase.co",
      "wss://abc.supabase.co",
    ]);
  });

  it("allows eval only in development", () => {
    expect(directive(policy, "script-src")).not.toContain("'unsafe-eval'");
    const dev = contentSecurityPolicy({ supabaseUrl: "https://abc.supabase.co", dev: true });
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
  });

  it("blocks framing, plugins and foreign base URLs", () => {
    expect(directive(policy, "frame-ancestors")).toEqual(["'none'"]);
    expect(directive(policy, "object-src")).toEqual(["'none'"]);
    expect(directive(policy, "base-uri")).toEqual(["'self'"]);
  });

  it("lets forms post to the payment gateway", () => {
    expect(directive(policy, "form-action")).toContain("https://securepay.sslcommerz.com");
  });
});

describe("cspHeader", () => {
  it("is report-only while the rollout flag is on", () => {
    const { key } = cspHeader({ supabaseUrl: "https://abc.supabase.co" });
    expect(key).toBe(CSP_REPORT_ONLY ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy");
    expect(CSP_REPORT_ONLY).toBe(true);
  });
});
