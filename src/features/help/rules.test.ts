import { describe, expect, it } from "vitest";
import { cleanPagePath, deviceLine, newTicketSchema, statusAfter } from "./rules";

describe("help rules", () => {
  it("the asker's reply opens it again; a team reply answers it; a note changes nothing", () => {
    expect(statusAfter("resolved", "user")).toBe("open");
    expect(statusAfter("open", "team")).toBe("answered");
    expect(statusAfter("answered", "note")).toBe("answered");
  });

  it("keeps only a path on this site", () => {
    expect(cleanPagePath("/bn/vets/dhaka/?q=1#x")).toBe("/bn/vets/dhaka/");
    expect(cleanPagePath("https://jotno.example/en/shop?token=abc")).toBe("/en/shop");
    expect(cleanPagePath("//evil.example/a")).toBeNull();
    expect(cleanPagePath("javascript:alert(1)")).toBeNull();
    expect(cleanPagePath("")).toBeNull();
  });

  it("names the device without telling who it is", () => {
    const android =
      "Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
    expect(deviceLine(android)).toBe("Android · Chrome");
    expect(deviceLine(null)).toBeNull();
  });

  it("asks for a subject and some detail", () => {
    expect(
      newTicketSchema.safeParse({ kind: "bug", subject: "Pay", body: "It failed twice today" }).success,
    ).toBe(true);
    expect(
      newTicketSchema.safeParse({ kind: "bug", subject: "P", body: "It failed twice today" }).success,
    ).toBe(false);
    expect(newTicketSchema.safeParse({ kind: "bug", subject: "Pay", body: "short" }).success).toBe(false);
  });
});
