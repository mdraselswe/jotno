import { describe, expect, it } from "vitest";
import { optionMatches } from "./search-select";

const dhaka = { value: "1", label: "ঢাকা", keywords: "Dhaka" };

describe("optionMatches", () => {
  it("matches every option on an empty query", () => {
    expect(optionMatches(dhaka, "  ")).toBe(true);
  });
  it("finds by label or keywords, any case", () => {
    expect(optionMatches(dhaka, "ঢাকা")).toBe(true);
    expect(optionMatches(dhaka, "DHA")).toBe(true);
    expect(optionMatches(dhaka, "khulna")).toBe(false);
  });
  it("needs every typed word", () => {
    const o = { value: "x", label: "Golden Retriever" };
    expect(optionMatches(o, "ret gold")).toBe(true);
    expect(optionMatches(o, "gold lab")).toBe(false);
  });
});
