import { questionPath, ROUTES } from "@/config/routes";
import { slugify } from "./slug";

/**
 * URLs of database pages, and which ones src/proxy.ts checks before they
 * render. With Cache Components the page shell (and its 200) is sent before a
 * page can call notFound(), so a missing vet or question would be a "soft 404";
 * the proxy looks it up first and answers a real 404 (or a 301 to the right URL).
 */

/** The readable part of a question's URL, from its title ("" when the title has no letters). */
export const questionSlug = (title: string) => slugify(title, "");

/** `/questions/<id>-<slug>`: the canonical path of a question. */
export const questionRoute = (q: { id: string; title: string }) => questionPath(q.id, questionSlug(q.title));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `<id>` or `<id>-<slug>` (the `[id]` route segment) → the id, or null when it isn't one. */
export function questionIdOf(segment: string): string | null {
  const id = segment.slice(0, 36).toLowerCase();
  if (!UUID.test(id)) return null;
  return segment.length === 36 || segment[36] === "-" ? id : null;
}

export type PageCheck =
  | { kind: "vet" | "article" | "product"; key: string }
  | { kind: "question"; id: string | null; segment: string };

/** Static pages that sit beside the dynamic ones (`/questions/ask`, `/shop/cart`). */
const STATIC: readonly string[] = Object.values(ROUTES);

/**
 * Which lookup a page path (without its language prefix) needs, or null for
 * every other page. Only the pages themselves: `/vet/<slug>/book` and the like
 * handle a missing vet on their own.
 */
export function pageToCheck(path: string): PageCheck | null {
  const clean = path.replace(/\/+$/, "");
  if (STATIC.includes(clean)) return null;
  const match = /^\/(vet|questions|articles|shop)\/([^/]+)$/.exec(clean);
  if (!match) return null;
  let segment: string;
  try {
    segment = decodeURIComponent(match[2] ?? "");
  } catch {
    segment = "";
  }
  switch (match[1]) {
    case "vet":
      return { kind: "vet", key: segment };
    case "articles":
      return { kind: "article", key: segment };
    case "shop":
      return { kind: "product", key: segment };
    default:
      return { kind: "question", id: questionIdOf(segment), segment };
  }
}
