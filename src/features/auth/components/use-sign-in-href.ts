"use client";

import type { Route } from "next";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { useLocale } from "@/i18n/client";
import { signInHref } from "../next-path";

const noop = () => () => {};

/**
 * The header's sign-in link, with the current page as `?next=` so signing in
 * brings the person back. The query string is read from `location` (not
 * `useSearchParams`, which would make every page client-render to its nearest
 * Suspense boundary); the server render has none, the client fills it in.
 */
export function useSignInHref(): Route {
  const locale = useLocale();
  const pathname = usePathname();
  const search = useSyncExternalStore(
    noop,
    () => window.location.search,
    () => "",
  );
  return signInHref(locale, pathname, search);
}
