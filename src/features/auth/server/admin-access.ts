import "server-only";
import { eq } from "drizzle-orm";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { cache } from "react";
import { serverEnv } from "@/config/env";
import { ROUTES } from "@/config/routes";
import { db, schema } from "@/infrastructure/db";
import { localeHref } from "@/lib/locale-href";
import { liveAreas, mayUse, type AdminAccess, type AdminScope } from "../admin-areas";
import { actionViewer, requireRole, type Viewer } from "./session";

/**
 * What this admin may work on now: super admins (and the first admins from
 * ADMIN_EMAILS) everything; others the areas given to them that haven't ended.
 * Null for anyone who isn't an admin.
 */
export const adminAccess = cache(async (viewer: Viewer | null): Promise<AdminAccess | null> => {
  if (!viewer || viewer.role !== "admin") return null;
  const [me] = await db()
    .select({ superAdmin: schema.profiles.superAdmin })
    .from(schema.profiles)
    .where(eq(schema.profiles.id, viewer.id))
    .limit(1);
  const fromEnv = viewer.email !== null && serverEnv().ADMIN_EMAILS.includes(viewer.email);
  if (me?.superAdmin || fromEnv) return { super: true, areas: [] };
  const grants = await db()
    .select({ area: schema.adminGrants.area, expiresAt: schema.adminGrants.expiresAt })
    .from(schema.adminGrants)
    .where(eq(schema.adminGrants.adminId, viewer.id));
  return { super: false, areas: liveAreas(grants, new Date()) };
});

/**
 * A page in an admin area: an admin who may use it, otherwise the admin home
 * (which says what they can use). Signed-out people go to sign in first.
 */
export async function requireArea(
  scope: AdminScope,
  locale: string,
  next: string,
): Promise<Viewer & { access: AdminAccess }> {
  const viewer = await requireRole(["admin"], locale, next);
  const access = await adminAccess(viewer);
  if (!access || !mayUse(access, scope))
    redirect(`${localeHref(locale, ROUTES.admin)}/?denied=${scope}` as Route);
  return { ...viewer, access };
}

/** For Server Actions in an admin area: the admin, or null when they may not. */
export async function actionArea(scope: AdminScope): Promise<Viewer | null> {
  const viewer = await actionViewer(["admin"]);
  if (!viewer || viewer.role !== "admin") return null;
  return mayUse(await adminAccess(viewer), scope) ? viewer : null;
}
