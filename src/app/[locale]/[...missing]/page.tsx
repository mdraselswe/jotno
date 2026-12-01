import type { Metadata } from "next";
import { notFound } from "next/navigation";

/**
 * A 404 has no canonical or hreflang links. The layout's point at the home page,
 * and this page's metadata is what a 404 here renders with (not-found.tsx's is not).
 */
export const metadata: Metadata = { alternates: null };

/**
 * Any other path under a language (`/en/legal/`, `/en/nope/`): answer with
 * [locale]/not-found.tsx, so the 404 is in the visitor's language. Without
 * this, unmatched URLs fall through to app/global-not-found.tsx, which only
 * knows the default language. Real pages always win over this catch-all.
 * src/proxy.ts also sends missing vets, questions, guides and products here.
 */
export default function MissingPage(): never {
  notFound();
}
