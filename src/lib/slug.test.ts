import { describe, expect, it } from "vitest";
import { shortId, slugify, transliterateBangla } from "./slug";

describe("slugify", () => {
  it("keeps Latin titles as before", () => {
    expect(slugify("Dr. Nusrat Jahan")).toBe("dr-nusrat-jahan");
    expect(slugify("Café au lait!")).toBe("cafe-au-lait");
  });

  it("writes Bangla in Latin letters", () => {
    expect(slugify("আমার বিড়ালের জ্বর")).toBe("amar-biraler-jwor");
    expect(slugify("কুকুরের টিকা কখন দেব?")).toBe("kukurer-tika-kokhon-deb");
    expect(slugify("বাংলাদেশ")).toBe("bangladesh");
    expect(slugify("ছাগলের ডায়রিয়া")).toBe("chhagoler-dayriya");
  });

  it("handles conjuncts, digits and mixed text", () => {
    expect(slugify("স্বাস্থ্য")).toBe("swasthy");
    expect(slugify("অম্বল")).toBe("ombol");
    expect(slugify("২ মাসের puppy")).toBe("2-maser-puppy");
  });

  it("is the same for composed and decomposed letters", () => {
    expect(transliterateBangla("বিড়াল")).toBe(transliterateBangla("বিড়াল"));
    expect(transliterateBangla("বিড়াল")).toBe("biral");
  });

  it("falls back when nothing is left, and never ends on a dash", () => {
    expect(slugify("???", "article")).toBe("article");
    expect(slugify("a".repeat(47) + " b")).not.toMatch(/-$/);
  });
});

describe("shortId", () => {
  it("is short and unambiguous", () => {
    expect(shortId()).toMatch(/^[a-km-np-z2-9]{4}$/);
  });
});
