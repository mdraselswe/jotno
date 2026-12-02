/**
 * What an admin may work on. A super admin may do everything, including
 * giving other admins areas (for good, or until a date). Every other admin
 * sees only the areas they were given. Pure: safe on the client too.
 */
export const ADMIN_AREAS = [
  "consults",
  "reports",
  "help",
  "appointments",
  "users",
  "vets",
  "featured",
  "referrals",
  "payments",
  "shop",
  "articles",
  "settings",
  "audit",
] as const;

export type AdminArea = (typeof ADMIN_AREAS)[number];

/** Managing the admin team itself: super admins only. */
export type AdminScope = AdminArea | "team";

export interface AreaGrant {
  area: string;
  /** Null: until taken back. */
  expiresAt: Date | null;
}

export interface AdminAccess {
  super: boolean;
  areas: readonly AdminArea[];
}

export const isAdminArea = (x: string): x is AdminArea => (ADMIN_AREAS as readonly string[]).includes(x);

/** The areas still in force now (expired and unknown ones dropped), in the usual order. */
export function liveAreas(grants: readonly AreaGrant[], now: Date): AdminArea[] {
  const live = new Set(grants.filter((g) => g.expiresAt === null || g.expiresAt > now).map((g) => g.area));
  return ADMIN_AREAS.filter((a) => live.has(a));
}

/** Whether this admin may use an area (super admins may use all, and only they manage the team). */
export function mayUse(access: AdminAccess | null, scope: AdminScope): boolean {
  if (!access) return false;
  if (access.super) return true;
  return scope !== "team" && access.areas.includes(scope);
}

/** How long a new grant lasts, as the team page offers it. */
export const GRANT_SPANS = ["forever", "1d", "7d", "30d", "date"] as const;
export type GrantSpan = (typeof GRANT_SPANS)[number];

/** When a grant made now for `span` ends (null: never; `date` is the last day, kept to its end in Dhaka). */
export function grantEnds(span: GrantSpan, now: Date, date?: string): Date | null {
  const day = 86_400_000;
  if (span === "forever") return null;
  if (span === "1d") return new Date(now.getTime() + day);
  if (span === "7d") return new Date(now.getTime() + 7 * day);
  if (span === "30d") return new Date(now.getTime() + 30 * day);
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  // The end of that day in Bangladesh (UTC+6): 23:59:59 local is 17:59:59 UTC.
  const end = new Date(`${date}T17:59:59.000Z`);
  return Number.isNaN(end.getTime()) ? null : end;
}
