import { site } from "@/config";
import { localePath } from "@/config/locale";
import { pageUrl, ROUTES } from "@/config/routes";

/**
 * schema.org JSON-LD builders (render with `<JsonLd data={…} />`). Search
 * engines use them for rich results and the site name; AI assistants use them
 * to know what Jotno is. Every URL is absolute.
 */
type Ld = Record<string, unknown>;

const base = () => site.url.replace(/\/$/, "");

/** Absolute URL of `route` in `locale`. */
export function absoluteUrl(route: string, locale: string): string {
  return base() + pageUrl(localePath(locale, route));
}

export const ORGANIZATION_ID = () => `${base()}/#organization`;
export const WEBSITE_ID = () => `${base()}/#website`;

/** Other names people search for: the Bangla name and the domain. */
const ALTERNATE_NAMES = ["যত্ন", "Jotno Care", "jotnocare", "jotnocare.com"];

/** The company behind the site (home page). `description` is in the page's language. */
export function organizationLd(description: string): Ld {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORGANIZATION_ID(),
    name: site.name,
    alternateName: ALTERNATE_NAMES,
    url: `${base()}/`,
    logo: { "@type": "ImageObject", url: `${base()}/icons/icon-512.png`, width: 512, height: 512 },
    image: `${base()}/og.png`,
    description,
    email: site.contact.email,
    areaServed: { "@type": "Country", name: "Bangladesh" },
    knowsLanguage: site.i18n.locales,
    knowsAbout: [
      "Veterinary medicine",
      "Pet care",
      "Livestock health",
      "Online veterinary consultation",
      "Pet vaccination",
      "Livestock vaccination",
      "Poultry diseases",
      "Pet food and supplies",
    ],
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: site.contact.email,
        areaServed: "BD",
        availableLanguage: ["Bengali", "English"],
      },
    ],
    sameAs: site.socials.map((s) => s.url),
  };
}

/** The About page, tied to the organisation it describes. */
export function aboutPageLd(locale: string, name: string, description: string): Ld {
  return {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    url: absoluteUrl(ROUTES.about, locale),
    name,
    description,
    inLanguage: locale,
    about: { "@id": ORGANIZATION_ID() },
    isPartOf: { "@id": WEBSITE_ID() },
  };
}

/** The site itself: its name in search results and the vet search box. */
export function websiteLd(locale: string, description: string): Ld {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID(),
    name: site.name,
    alternateName: ALTERNATE_NAMES,
    url: `${base()}/`,
    description,
    inLanguage: locale,
    publisher: { "@id": ORGANIZATION_ID() },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${absoluteUrl(ROUTES.vets, locale)}?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

/** Home → … → this page. `route` of each crumb is from ROUTES or a path helper. */
export function breadcrumbLd(locale: string, crumbs: readonly { name: string; route: string }[]): Ld {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: absoluteUrl(c.route, locale),
    })),
  };
}

/** Questions and answers shown on the page (the text must be visible there too). */
export function faqLd(items: readonly { q: string; a: string }[]): Ld {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Minutes after midnight → "17:30" (midnight at the end of a day is "23:59", as Google suggests). */
const clockTime = (minute: number) =>
  minute >= 1440
    ? "23:59"
    : `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/**
 * Weekly clinic hours (weekday 0 = Sunday, minutes after local midnight) as
 * schema.org OpeningHoursSpecification: one entry per time block, with every
 * day that has it.
 */
export function openingHoursLd(
  hours: readonly { weekday: number; startMinute: number; endMinute: number }[],
): Ld[] {
  const blocks = new Map<string, { opens: string; closes: string; days: string[] }>();
  for (const h of hours) {
    const day = WEEKDAYS[h.weekday];
    if (!day || h.endMinute <= h.startMinute) continue;
    const opens = clockTime(h.startMinute);
    const closes = clockTime(h.endMinute);
    const key = `${opens}-${closes}`;
    const block = blocks.get(key) ?? { opens, closes, days: [] };
    if (!block.days.includes(day)) block.days.push(day);
    blocks.set(key, block);
  }
  return [...blocks.values()].map((b) => ({
    "@type": "OpeningHoursSpecification",
    dayOfWeek: b.days.map((d) => `https://schema.org/${d}`),
    opens: b.opens,
    closes: b.closes,
  }));
}

/** Prices in minor units → a schema.org priceRange such as "৳300–৳500" (Latin digits, site currency). */
export function priceRangeLd(amounts: readonly number[]): string | undefined {
  const values = amounts.filter((a) => Number.isFinite(a) && a > 0);
  if (values.length === 0) return undefined;
  const money = new Intl.NumberFormat("en", {
    style: "currency",
    currency: site.i18n.currency,
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
  });
  const low = money.format(Math.min(...values) / 100);
  const high = money.format(Math.max(...values) / 100);
  return low === high ? low : `${low}–${high}`;
}

/** Full names of the registration bodies vets list (the profile stores the short form). */
const REGISTRATION_BODIES: Record<string, string> = { BVC: "Bangladesh Veterinary Council" };

/** A vet's professional registration (BVC number) as a schema.org credential. */
export function registrationLd(body: string, number: string, name: string): Ld {
  return {
    "@type": "EducationalOccupationalCredential",
    credentialCategory: "license",
    name,
    identifier: number,
    recognizedBy: { "@type": "Organization", name: REGISTRATION_BODIES[body] ?? body },
  };
}

/** Reviews shown on the page, as schema.org Review items (`author` falls back to `anonymous`). */
export function reviewsLd(
  reviews: readonly { rating: number; body: string | null; createdAt: Date; ownerName: string | null }[],
  anonymous: string,
): Ld[] {
  return reviews.map((r) => ({
    "@type": "Review",
    reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
    author: { "@type": "Person", name: r.ownerName ?? anonymous },
    datePublished: r.createdAt.toISOString().slice(0, 10),
    ...(r.body ? { reviewBody: r.body } : {}),
  }));
}
