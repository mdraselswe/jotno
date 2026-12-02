import { z } from "zod";

/** What a help message is about (the form's first question). */
export const HELP_KINDS = ["bug", "payment", "account", "idea", "other"] as const;
export type HelpKind = (typeof HELP_KINDS)[number];

/** open: waiting for the team · answered: the team replied · resolved: done (a reply opens it again). */
export const HELP_STATUSES = ["open", "answered", "resolved"] as const;
export type HelpStatus = (typeof HELP_STATUSES)[number];

export const isHelpStatus = (x: string): x is HelpStatus => (HELP_STATUSES as readonly string[]).includes(x);

export const HELP_LIMITS = { subjectMin: 3, subjectMax: 120, bodyMin: 10, bodyMax: 4_000 } as const;

export const helpBody = z
  .string()
  .trim()
  .min(HELP_LIMITS.bodyMin, { message: "help.tooShort" })
  .max(HELP_LIMITS.bodyMax);

export const newTicketSchema = z.object({
  kind: z.enum(HELP_KINDS),
  subject: z
    .string()
    .trim()
    .min(HELP_LIMITS.subjectMin, { message: "help.subjectShort" })
    .max(HELP_LIMITS.subjectMax),
  body: helpBody,
  pagePath: z.string().max(300).optional(),
});

/** Where a request stands after someone writes: the asker reopens it, a team reply answers it (notes change nothing). */
export function statusAfter(current: HelpStatus, by: "user" | "team" | "note"): HelpStatus {
  if (by === "note") return current;
  return by === "team" ? "answered" : "open";
}

/**
 * The page a request came from, kept as a path on this site only (never a
 * full address or query: those can carry tokens or personal data).
 */
export function cleanPagePath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let path = raw.trim();
  try {
    if (/^https?:\/\//i.test(path)) path = new URL(path).pathname;
  } catch {
    return null;
  }
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  path = path.split(/[?#]/)[0] ?? "";
  return path.slice(0, 200) || null;
}

/** A short device line from the user agent ("Android · Chrome"), nothing that tells who it is. */
export function deviceLine(ua: string | null | undefined): string | null {
  if (!ua) return null;
  const os = /Android/i.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/i.test(ua)
      ? "iOS"
      : /Windows/i.test(ua)
        ? "Windows"
        : /Mac OS X|Macintosh/i.test(ua)
          ? "macOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : "Other";
  const browser = /EdgA?\//.test(ua)
    ? "Edge"
    : /SamsungBrowser\//.test(ua)
      ? "Samsung Internet"
      : /OPR\/|Opera/.test(ua)
        ? "Opera"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Chrome\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : "Other";
  return `${os} · ${browser}`;
}
