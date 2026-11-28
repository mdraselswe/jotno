import { z } from "zod";
import { BREEDS, DISTRICTS, SPECIES } from "@/content/geo";

/**
 * Free adoption: the rules every post and every contact request follows
 * (docs/adr/0013). Pure, so the form, the server and the tests share them.
 */

/** Bump when the pledge or the rules page changes in meaning; each post and contact request records it. */
export const RULES_VERSION = "2026-11-29";

/** Only animals people keep at home: no birds or wild animals (Wildlife Act 2012), no livestock trade. */
export const ADOPTION_SPECIES_SLUGS = ["cat", "dog", "rabbit"] as const;
export const ADOPTION_SPECIES = SPECIES.filter((s) =>
  (ADOPTION_SPECIES_SLUGS as readonly string[]).includes(s.slug),
);
export const isAdoptionSpecies = (id: number | null | undefined) => ADOPTION_SPECIES.some((s) => s.id === id);

export const LIMITS = {
  nameMax: 40,
  descriptionMin: 30,
  descriptionMax: 1000,
  photosMax: 3,
  /** A post stays up this long, then closes unless the owner renews it. */
  days: 30,
  /** Open posts one person can have at a time. */
  openPostsMax: 5,
  /** Photos of an adopted or closed post are deleted this long after it ends. */
  keepPhotosDays: 7,
  /** Reports from different people that take a post down until an admin looks. */
  autoHideReports: 3,
} as const;

const LATIN_DIGITS = (s: string) => s.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));

/** Words that say "free", which contain a money word ("বিনামূল্যে" has "মূল্য"). Removed before checking. */
const FREE_PHRASES = [/বিনা\s*মূল্যে?/g, /বিনামূল্যে?/g, /\bfree\s+of\s+(cost|charge)\b/gi, /\bfree\b/gi];

/** Money words. Bangla has no word boundaries in regex, so these match inside words too. */
const MONEY_BN = /টাকা|দাম|মূল্য|বিক্রি|বিক্রয়|বিকাশ|নগদে|রকেট|পেমেন্ট|৳/;
const MONEY_LATIN =
  /\b(tk|taka|bdt|price|prices|priced|sell|selling|sale|bkash|nagad|payment|fee|fees)\b|\$|\d+\s*\/-/i;
/** Short Bangla words that only count on their own ("ফি" is also the start of "ফিরে"). */
const MONEY_BN_TOKENS = new Set(["ফি", "ফী"]);

/** A Bangladeshi mobile number anywhere in the text (spaces, dashes, +88, Bangla digits). */
function hasPhone(text: string): boolean {
  const compact = LATIN_DIGITS(text).replace(/[\s\-().]/g, "");
  return /(?:\+?88)?01[3-9]\d{8}/.test(compact);
}

export type Forbidden = "money" | "phone";

/**
 * Why a post's text can't go up: it asks for money, or it puts a phone number
 * where everyone can see it (the number is shown only after the pledge).
 */
export function findForbidden(text: string): Forbidden | null {
  if (hasPhone(text)) return "phone";
  let rest = LATIN_DIGITS(text);
  for (const phrase of FREE_PHRASES) rest = rest.replace(phrase, " ");
  if (MONEY_BN.test(rest) || MONEY_LATIN.test(rest)) return "money";
  const tokens = rest.split(/[\s,.;:!?()[\]{}"'।/\\-]+/);
  if (tokens.some((tok) => MONEY_BN_TOKENS.has(tok))) return "money";
  return null;
}

/** A birthday from an approximate age, so the age on the post stays right as time passes. */
export function birthDateFromAge(n: number, unit: "months" | "years", today: string): string {
  const [y, m, d] = today.split("-").map(Number);
  const months = unit === "years" ? n * 12 : n;
  const date = new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1 - months, Math.min(d ?? 1, 28)));
  return date.toISOString().slice(0, 10);
}

/** "01712345678" → WhatsApp chat link (international format, no plus). */
export const whatsappHref = (phone: string) => `https://wa.me/88${phone}`;
export const telHref = (phone: string) => `tel:+88${phone}`;

/** The post is up and can be contacted. */
export function isLive(post: { status: string; expiresAt: Date }, now: Date): boolean {
  return post.status === "available" && post.expiresAt.getTime() > now.getTime();
}

/** Days left before a live post closes (0 on the last day). */
export function daysLeft(expiresAt: Date, now: Date): number {
  return Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 86_400_000));
}

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** What the post form sends. The server checks photo ownership and the area on top. */
export const adoptionInputSchema = z
  .object({
    patientId: z.uuid().nullable(),
    name: z.string().trim().min(1).max(LIMITS.nameMax),
    speciesId: z.number().int().refine(isAdoptionSpecies, "species"),
    breedId: z.number().int().positive().nullable(),
    sex: z.enum(["male", "female", "unknown"]),
    birthDate: isoDay.nullable(),
    vaccinated: z.boolean(),
    neutered: z.boolean(),
    districtId: z
      .number()
      .int()
      .refine((id) => DISTRICTS.some((d) => d.id === id), "district"),
    areaId: z.number().int().positive().nullable(),
    description: z.string().trim().min(LIMITS.descriptionMin).max(LIMITS.descriptionMax),
    photoPaths: z.array(z.string()).min(1).max(LIMITS.photosMax),
    contactPhone: z.string(),
    onWhatsapp: z.boolean(),
    /** "I look after this pet and give it free": required on every post and edit. */
    pledge: z.literal(true),
  })
  .refine((v) => v.breedId === null || BREEDS.some((b) => b.id === v.breedId && b.sp === v.speciesId), {
    path: ["breedId"],
    message: "breed",
  });

export type AdoptionInput = z.input<typeof adoptionInputSchema>;

/** A birthday in the past and less than 30 years ago. */
export function plausibleBirthDate(birthDate: string | null, today: string): boolean {
  if (!birthDate) return true;
  if (birthDate > today) return false;
  const [y] = today.split("-").map(Number);
  return birthDate >= `${(y ?? 2000) - 30}-01-01`;
}
