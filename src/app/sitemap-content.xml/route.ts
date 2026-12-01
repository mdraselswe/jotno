import { isIndexable, site } from "@/config";
import { isLocale, LOCALES, localePath } from "@/config/locale";
import {
  adoptPath,
  articlePath,
  districtPath,
  pageUrl,
  productPath,
  speciesPath,
  vetPath,
} from "@/config/routes";
import { DISTRICTS } from "@/content/geo";
import { districtSlug } from "@/content/places";
import { SPECIES_PAGE_SLUGS } from "@/content/species-pages";
import { liveAdoptionIds } from "@/features/adoption/server";
import { publishedArticleSlugs } from "@/features/articles/server";
import { vetCountsByDistrict, vetCountsBySpecies, verifiedVetSlugs } from "@/features/providers/server";
import { answeredQuestionIds } from "@/features/questions/server";
import { activeProductSlugs } from "@/features/shop/server";
import { questionRoute } from "@/lib/content-url";

/**
 * Database pages (vets, answered questions, guides, products, open adoption posts) in every
 * language; questions and guides only in the language they are written in. Demo rows
 * are left out. The static pages are in /sitemap.xml (scripts/generate-assets.ts);
 * robots.txt lists both.
 */
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function GET() {
  // The demo site lists nothing (see isIndexable).
  if (!isIndexable) return new Response("Not found", { status: 404 });
  const [vets, districts, species, questions, articles, products, adoptions] = await Promise.all([
    verifiedVetSlugs(),
    vetCountsByDistrict(),
    vetCountsBySpecies(),
    answeredQuestionIds(),
    publishedArticleSlugs(),
    activeProductSlugs(),
    liveAdoptionIds(),
  ]);
  // `lang`: text written in one language (questions, guides) is listed only in that one,
  // without hreflang links (the other language's copy is the same text, canonical to it).
  const routes: { route: string; lastmod?: Date; lang?: string }[] = [
    ...vets.map((v) => ({ route: vetPath(v.slug), lastmod: v.updatedAt })),
    // District pages with at least one real vet (the others are noindex).
    ...districts.flatMap((row) => {
      const d = DISTRICTS.find((x) => x.id === row.districtId);
      return d ? [{ route: districtPath(districtSlug(d)), lastmod: row.updatedAt }] : [];
    }),
    // Animal pages with at least one real vet.
    ...species
      .filter((row) => (SPECIES_PAGE_SLUGS as readonly string[]).includes(row.slug))
      .map((row) => ({ route: speciesPath(row.slug), lastmod: row.updatedAt })),
    ...questions.map((q) => ({ route: questionRoute(q), lastmod: q.createdAt, lang: q.lang })),
    ...articles.map((a) => ({ route: articlePath(a.slug), lastmod: a.updatedAt, lang: a.lang })),
    ...products.map((p) => ({ route: productPath(p.slug) })),
    // Open adoption posts only: they end within 30 days and drop out again.
    ...adoptions.map((a) => ({ route: adoptPath(a.id), lastmod: a.updatedAt })),
  ];
  const base = site.url.replace(/\/$/, "");
  const urls = routes.flatMap(({ route, lastmod, lang }) =>
    (lang && isLocale(lang) ? [lang] : LOCALES).map((locale) => {
      const alternates = lang
        ? ""
        : [...LOCALES, "x-default"]
            .map((l) => {
              const href = base + pageUrl(localePath(l === "x-default" ? site.i18n.defaultLocale : l, route));
              return `<xhtml:link rel="alternate" hreflang="${l}" href="${escape(href)}"/>`;
            })
            .join("");
      return `<url><loc>${escape(base + pageUrl(localePath(locale, route)))}</loc>${lastmod ? `<lastmod>${lastmod.toISOString()}</lastmod>` : ""}${alternates}</url>`;
    }),
  );
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls.join("")}</urlset>`;
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
