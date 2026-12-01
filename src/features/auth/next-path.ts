import type { Route } from "next";
import { isLocale, localePath, splitLocale } from "@/config/locale";

/**
 * Where to go after sign-in. Only our own paths (no `//evil.com`, no full
 * URLs), otherwise the fallback. A path without a locale gets the current one.
 */
export function safeNext(next: string | null | undefined, fallback: string, locale: string): Route {
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.includes("\\") ||
    // Browsers drop tabs and newlines from URLs: "/<tab>/evil.com" becomes "//evil.com".
    /[\s\u0000-\u001f]/.test(next) ||
    next.includes("://")
  ) {
    return fallback as Route;
  }
  const first = next.split("/")[1] ?? "";
  return (isLocale(first) ? next : localePath(locale, next)) as Route;
}

/** Pages where coming back after sign-in makes no sense: the home page and the sign-in pages. */
const NO_RETURN = new Set(["/", "/login/", "/onboarding/", "/auth/callback/"]);

/**
 * The sign-in link for a header button: it carries the page the person is on
 * (`?next=`), so signing in from a vet's page brings them back to it.
 * `pathname` may be the internal `/<default>/…` form; it's turned into the public one.
 */
export function signInHref(locale: string, pathname: string, search = ""): Route {
  const login = localePath(locale, "/login");
  const { locale: pageLocale, path } = splitLocale(pathname);
  const slashed = path.endsWith("/") ? path : `${path}/`;
  if (NO_RETURN.has(slashed)) return login as Route;
  const next = localePath(pageLocale, path) + (search.startsWith("?") ? search : search ? `?${search}` : "");
  return `${login}?next=${encodeURIComponent(next)}` as Route;
}
