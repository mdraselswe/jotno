import { describe, expect, it } from "vitest";
import { pageToCheck, questionIdOf, questionRoute, questionSlug } from "./content-url";

const ID = "3f2a8c1e-5b7d-4e2f-9a10-6c4d2b8e7f01";

describe("question URLs", () => {
  it("put a readable slug after the id", () => {
    expect(questionRoute({ id: ID, title: "আমার বিড়ালের জ্বর" })).toBe(`/questions/${ID}-amar-biraler-jwor`);
    expect(questionRoute({ id: ID, title: "Why does my dog itch?" })).toBe(
      `/questions/${ID}-why-does-my-dog-itch`,
    );
  });

  it("keep the bare id when the title has no letters", () => {
    expect(questionSlug("???")).toBe("");
    expect(questionRoute({ id: ID, title: "???" })).toBe(`/questions/${ID}`);
  });

  it("read the id from the URL segment", () => {
    expect(questionIdOf(ID)).toBe(ID);
    expect(questionIdOf(`${ID}-amar-biraler-jwor`)).toBe(ID);
    expect(questionIdOf(`${ID}x`)).toBeNull();
    expect(questionIdOf("ask")).toBeNull();
    expect(questionIdOf("not-a-uuid-but-long-enough-to-slice-0123")).toBeNull();
  });
});

describe("pages the proxy checks", () => {
  it("finds the dynamic pages", () => {
    expect(pageToCheck("/vet/dr-rahim-x7k2/")).toEqual({ kind: "vet", key: "dr-rahim-x7k2" });
    expect(pageToCheck("/articles/cat-flu-a2b3")).toEqual({ kind: "article", key: "cat-flu-a2b3" });
    expect(pageToCheck("/shop/cat-food-1kg/")).toEqual({ kind: "product", key: "cat-food-1kg" });
    expect(pageToCheck(`/questions/${ID}-slug/`)).toEqual({
      kind: "question",
      id: ID,
      segment: `${ID}-slug`,
    });
    expect(pageToCheck("/questions/nonsense/")).toEqual({ kind: "question", id: null, segment: "nonsense" });
  });

  it("leaves static pages, sub-pages and lists alone", () => {
    expect(pageToCheck("/questions/ask/")).toBeNull();
    expect(pageToCheck("/shop/cart/")).toBeNull();
    expect(pageToCheck("/vet/dr-rahim/book/")).toBeNull();
    expect(pageToCheck("/vets/")).toBeNull();
    expect(pageToCheck("/questions/")).toBeNull();
    expect(pageToCheck("/")).toBeNull();
  });

  it("survives a broken percent-encoding", () => {
    expect(pageToCheck("/vet/%E0%A4/")).toEqual({ kind: "vet", key: "" });
  });
});
