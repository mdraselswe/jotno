import { describe, expect, it } from "vitest";
import { safeNext, signInHref } from "./next-path";

describe("safeNext", () => {
  const fallback = "/account";

  it("keeps our own paths and adds the locale when missing", () => {
    expect(safeNext("/admin/", fallback, "bn")).toBe("/admin/");
    expect(safeNext("/en/admin/", fallback, "bn")).toBe("/en/admin/");
    expect(safeNext("/admin/", fallback, "en")).toBe("/en/admin/");
  });

  it("falls back for anything that could leave the site", () => {
    for (const bad of [
      null,
      "",
      "admin",
      "//evil.com",
      "/\\evil.com",
      "https://evil.com",
      "/x?u=https://evil.com",
      "/\t/evil.com",
      "/\n/evil.com",
      "/ /evil.com",
    ]) {
      expect(safeNext(bad, fallback, "bn"), String(bad)).toBe(fallback);
    }
  });
});

describe("signInHref", () => {
  it("carries the page the person is on", () => {
    expect(signInHref("bn", "/vets/dr-x/")).toBe(`/login?next=${encodeURIComponent("/vets/dr-x/")}`);
    expect(signInHref("en", "/en/vets/dr-x/", "?tab=a")).toBe(
      `/en/login?next=${encodeURIComponent("/en/vets/dr-x/?tab=a")}`,
    );
  });

  it("drops the internal default-locale prefix", () => {
    expect(signInHref("bn", "/bn/questions/")).toBe(`/login?next=${encodeURIComponent("/questions/")}`);
  });

  it("adds nothing on the home page or the sign-in pages", () => {
    expect(signInHref("bn", "/")).toBe("/login");
    expect(signInHref("en", "/en")).toBe("/en/login");
    expect(signInHref("bn", "/login/")).toBe("/login");
  });
});
