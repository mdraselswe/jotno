import { describe, expect, it } from "vitest";
import { site } from "@/config";
import { ROUTES } from "@/config/routes";
import {
  absoluteUrl,
  breadcrumbLd,
  faqLd,
  openingHoursLd,
  organizationLd,
  priceRangeLd,
  registrationLd,
  reviewsLd,
  websiteLd,
} from "./structured-data";

describe("structured data", () => {
  it("gives absolute URLs with the language prefix and trailing slash", () => {
    expect(absoluteUrl(ROUTES.vets, site.i18n.defaultLocale)).toBe(`${site.url}/vets/`);
  });

  it("numbers breadcrumbs from 1 and links each crumb", () => {
    const ld = breadcrumbLd(site.i18n.defaultLocale, [
      { name: "Home", route: ROUTES.home },
      { name: "Vets", route: ROUTES.vets },
    ]);
    expect(ld["@type"]).toBe("BreadcrumbList");
    expect(ld.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: `${site.url}/` },
      { "@type": "ListItem", position: 2, name: "Vets", item: `${site.url}/vets/` },
    ]);
  });

  it("turns each FAQ item into a question with its answer", () => {
    const ld = faqLd([{ q: "Q?", a: "A." }]);
    expect(ld.mainEntity).toEqual([
      { "@type": "Question", name: "Q?", acceptedAnswer: { "@type": "Answer", text: "A." } },
    ]);
  });

  it("links the website to the organization and searches vets", () => {
    const org = organizationLd("d");
    const web = websiteLd(site.i18n.defaultLocale, "d");
    expect(web.publisher).toEqual({ "@id": org["@id"] });
    expect(JSON.stringify(web.potentialAction)).toContain("/vets/?q={search_term_string}");
    expect(org.sameAs).toEqual(site.socials.map((s) => s.url));
  });

  it("groups clinic hours by time block", () => {
    const ld = openingHoursLd([
      { weekday: 6, startMinute: 17 * 60, endMinute: 21 * 60 },
      { weekday: 0, startMinute: 17 * 60, endMinute: 21 * 60 },
      { weekday: 0, startMinute: 9 * 60 + 30, endMinute: 1440 },
      { weekday: 9, startMinute: 0, endMinute: 60 },
      { weekday: 1, startMinute: 600, endMinute: 600 },
    ]);
    expect(ld).toEqual([
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["https://schema.org/Saturday", "https://schema.org/Sunday"],
        opens: "17:00",
        closes: "21:00",
      },
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["https://schema.org/Sunday"],
        opens: "09:30",
        closes: "23:59",
      },
    ]);
    expect(openingHoursLd([])).toEqual([]);
  });

  it("writes a price range in the site currency with Latin digits", () => {
    expect(priceRangeLd([30_000, 50_000])).toMatch(/^\D*300\D*–\D*500$/);
    expect(priceRangeLd([30_000, 30_000])).toMatch(/^\D*300$/);
    expect(priceRangeLd([0])).toBeUndefined();
  });

  it("names the registration body in full", () => {
    const ld = registrationLd("BVC", "1234", "BVC reg. 1234");
    expect(ld.identifier).toBe("1234");
    expect(ld.recognizedBy).toEqual({ "@type": "Organization", name: "Bangladesh Veterinary Council" });
    expect(registrationLd("XYZ", "1", "x").recognizedBy).toEqual({ "@type": "Organization", name: "XYZ" });
  });

  it("gives every review an author and a date", () => {
    const [review] = reviewsLd(
      [{ rating: 4, body: null, createdAt: new Date("2026-11-30T20:00:00Z"), ownerName: null }],
      "Pet owner",
    );
    expect(review).toEqual({
      "@type": "Review",
      reviewRating: { "@type": "Rating", ratingValue: 4, bestRating: 5, worstRating: 1 },
      author: { "@type": "Person", name: "Pet owner" },
      datePublished: "2026-11-30",
    });
  });
});
