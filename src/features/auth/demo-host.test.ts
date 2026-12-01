import { describe, expect, it } from "vitest";
import { isDemoHost } from "./demo-host";

describe("isDemoHost", () => {
  const demo = "demo.jotnocare.com";

  it("allows the demo host", () => {
    expect(isDemoHost("https://demo.jotnocare.com", demo)).toBe(true);
  });

  it("refuses the live site", () => {
    expect(isDemoHost("https://jotnocare.com", demo)).toBe(false);
    expect(isDemoHost("https://www.jotnocare.com", demo)).toBe(false);
  });

  it("refuses look-alike hosts", () => {
    expect(isDemoHost("https://demo.jotnocare.com.evil.test", demo)).toBe(false);
    expect(isDemoHost("https://xdemo.jotnocare.com", demo)).toBe(false);
  });

  it("allows a local machine", () => {
    expect(isDemoHost("http://localhost:3000", demo)).toBe(true);
    expect(isDemoHost("http://127.0.0.1:3000", demo)).toBe(true);
  });

  it("refuses when no demo host is configured or the URL is broken", () => {
    expect(isDemoHost("https://demo.jotnocare.com", undefined)).toBe(false);
    expect(isDemoHost("not a url", demo)).toBe(false);
  });
});
