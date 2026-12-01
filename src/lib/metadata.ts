import type { Metadata } from "next";
import { site } from "@/config";
import { DEFAULT_LOCALE, isLocale, LOCALES, localePath } from "@/config/locale";
import { pageUrl } from "@/config/routes";
import { ogImages } from "./og";
import { stripAccent } from "./rich-text";

/** `?page=N` for a list page past the first, else nothing. */
const pageQuery = (page?: number) => (page && page > 1 ? `?page=${page}` : "");

/**
 * The list page number from `?page=` (1 when missing or not a whole number), so a
 * later page can be its own canonical URL instead of pointing at the first page.
 */
export function pageNumber(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && /^\d{1,4}$/.test(raw) ? Math.max(1, Number(raw)) : 1;
}

/**
 * hreflang links for one page: every language, plus `x-default` (the default
 * language, served at the unprefixed URL). `route` is from ROUTES or a path helper.
 */
export function languageAlternates(route: string, page?: number): Record<string, string> {
  const q = pageQuery(page);
  return {
    ...Object.fromEntries(LOCALES.map((l) => [l, pageUrl(localePath(l, route)) + q])),
    "x-default": pageUrl(localePath(site.i18n.defaultLocale, route)) + q,
  };
}

/** Open Graph locale (`bn` → `bn_BD`): Facebook and LinkedIn expect language_TERRITORY. */
export function ogLocale(locale: string): string {
  const territory: Record<string, string> = { bn: "BD", en: "US" };
  const t = territory[locale];
  return t ? `${locale}_${t}` : locale;
}

/** Canonical URL of `route` in `locale` (with `?page=N` past the first page), plus its hreflang links. */
export function pageAlternates(
  route: string,
  locale: string,
  page?: number,
): NonNullable<Metadata["alternates"]> {
  return {
    canonical: pageUrl(localePath(locale, route)) + pageQuery(page),
    languages: languageAlternates(route, page),
  };
}

/**
 * The language user-written text is in: Bangla when it has at least as many
 * Bangla characters as Latin letters, else English (each only when the site has it).
 */
export function textLocale(text: string): string {
  const bangla = text.match(/[ঀ-৿]/g)?.length ?? 0;
  const latin = text.match(/[A-Za-z]/g)?.length ?? 0;
  const lang = bangla === 0 && latin === 0 ? DEFAULT_LOCALE : bangla >= latin ? "bn" : "en";
  return isLocale(lang) ? lang : DEFAULT_LOCALE;
}

/**
 * Canonical for a page whose text is written in one language (a question, a
 * guide): every language's copy points at the one in `lang`, and there are no
 * hreflang links, since the other copies are the same text, not translations.
 */
export function contentAlternates(route: string, locale: string, lang: string): { canonical: string } {
  return { canonical: pageUrl(localePath(isLocale(lang) ? lang : locale, route)) };
}

/**
 * Per-page metadata with a canonical URL and hreflang links to the same page
 * in every language. Titles may contain [accent] markup. `route` is from ROUTES;
 * `page` is the list page (`?page=N`), which keeps its own canonical URL.
 */
export function pageMetadata(
  title: string,
  description: string,
  route: string,
  locale: string,
  page?: number,
): Metadata {
  const plain = stripAccent(title);
  const url = pageUrl(localePath(locale, route)) + pageQuery(page);
  return {
    title: plain,
    description,
    alternates: pageAlternates(route, locale, page),
    openGraph: {
      type: "website",
      siteName: site.name,
      title: plain,
      description,
      url,
      locale: ogLocale(locale),
      images: ogImages(),
    },
  };
}
