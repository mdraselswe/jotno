import { describe, expect, it } from "vitest";
import { site } from "@/config";
import { LOCALES } from "@/config/locale";
import {
  contentAlternates,
  languageAlternates,
  ogLocale,
  pageMetadata,
  pageNumber,
  textLocale,
} from "./metadata";

describe("page metadata", () => {
  it("links every language and x-default (the default language)", () => {
    const links = languageAlternates("/vets");
    for (const l of LOCALES) expect(links[l]).toMatch(/\/vets\/$/);
    expect(links["x-default"]).toBe(links[site.i18n.defaultLocale]);
  });

  it("uses the page's own URL as canonical", () => {
    const meta = pageMetadata("[Find] a vet", "d", "/vets", site.i18n.defaultLocale);
    expect(meta.title).toBe("Find a vet");
    expect(meta.alternates?.canonical).toBe("/vets/");
  });

  it("keeps a later list page as its own canonical, in every language", () => {
    const meta = pageMetadata("Vets", "d", "/vets", site.i18n.defaultLocale, 3);
    expect(meta.alternates?.canonical).toBe("/vets/?page=3");
    expect(meta.openGraph?.url).toBe("/vets/?page=3");
    const links = languageAlternates("/vets", 3);
    for (const l of LOCALES) expect(links[l]).toMatch(/\/vets\/\?page=3$/);
    expect(pageMetadata("Vets", "d", "/vets", site.i18n.defaultLocale, 1).alternates?.canonical).toBe(
      "/vets/",
    );
  });

  it("reads the page number from ?page=", () => {
    expect(pageNumber("4")).toBe(4);
    expect(pageNumber(["2", "9"])).toBe(2);
    expect(pageNumber(undefined)).toBe(1);
    expect(pageNumber("0")).toBe(1);
    expect(pageNumber("2abc")).toBe(1);
    expect(pageNumber("99999")).toBe(1);
  });

  it("points every copy of one-language text at its own language, without hreflang", () => {
    const other = LOCALES.find((l) => l !== site.i18n.defaultLocale) ?? site.i18n.defaultLocale;
    const alt = contentAlternates("/questions/x", other, site.i18n.defaultLocale);
    expect(alt.canonical).toBe("/questions/x/");
    expect(Object.keys(alt)).toEqual(["canonical"]);
    // An unknown language keeps the page's own URL.
    expect(contentAlternates("/questions/x", other, "xx").canonical).toBe(
      contentAlternates("/questions/x", other, other).canonical,
    );
  });

  it("tells Bangla text from English", () => {
    expect(textLocale("আমার বিড়ালের জ্বর")).toBe("bn");
    expect(textLocale("My cat has a fever")).toBe("en");
    expect(textLocale("আমার cat এর জ্বর কেন হচ্ছে")).toBe("bn");
    expect(textLocale("123 ?")).toBe(site.i18n.defaultLocale);
  });

  it("gives Open Graph a territory", () => {
    expect(ogLocale("bn")).toBe("bn_BD");
    expect(ogLocale("xx")).toBe("xx");
  });
});
