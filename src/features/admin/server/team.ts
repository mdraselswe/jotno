"use server";

import { and, asc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ADMIN_AREAS, GRANT_SPANS, grantEnds, type AdminArea } from "@/features/auth";
import { actionArea, setRole } from "@/features/auth/server";
import { db, schema } from "@/infrastructure/db";
import { audit, rateLimit } from "@/infrastructure/db/helpers";
import type { AdminResult } from "./actions";

const G = schema.adminGrants;
const Pr = schema.profiles;
const uuid = z.uuid();

export interface TeamMember {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  superAdmin: boolean;
  grants: { area: AdminArea; expiresAt: Date | null; note: string | null; by: string | null }[];
}

/** Every admin, super admins first, with the areas they were given (ended ones left out). */
export async function adminTeam(): Promise<TeamMember[] | null> {
  if (!(await actionArea("team"))) return null;
  const people = await db()
    .select({ id: Pr.id, name: Pr.fullName, email: Pr.email, phone: Pr.phone, superAdmin: Pr.superAdmin })
    .from(Pr)
    .where(eq(Pr.role, "admin"))
    .orderBy(sql`${Pr.superAdmin} desc`, asc(Pr.fullName))
    .limit(200);
  const grants = await db()
    .select({
      adminId: G.adminId,
      area: G.area,
      expiresAt: G.expiresAt,
      note: G.note,
      by: sql<string | null>`(select coalesce(full_name, email) from profiles g where g.id = ${G.grantedBy})`,
    })
    .from(G)
    .where(sql`${G.expiresAt} is null or ${G.expiresAt} > now()`);
  return people.map((p) => ({
    ...p,
    grants: ADMIN_AREAS.flatMap((area) =>
      grants
        .filter((g) => g.adminId === p.id && g.area === area)
        .map((g) => ({ area, expiresAt: g.expiresAt, note: g.note, by: g.by })),
    ),
  }));
}

const grantSchema = z.object({
  adminId: uuid,
  areas: z.array(z.enum(ADMIN_AREAS)).min(1).max(ADMIN_AREAS.length),
  span: z.enum(GRANT_SPANS),
  date: z.string().max(10).optional(),
  note: z.string().trim().max(200).optional(),
});

/** Super admin: give an admin some areas, for good or until a day (a second grant replaces the first). */
export async function grantAreas(input: z.input<typeof grantSchema>): Promise<AdminResult> {
  const me = await actionArea("team");
  if (!me) return { ok: false, error: "team.superOnly" };
  const parsed = grantSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "team.pickArea" };
  const { adminId, areas, span, date, note } = parsed.data;
  const now = new Date();
  const expiresAt = grantEnds(span, now, date);
  if (span !== "forever" && (!expiresAt || expiresAt <= now)) return { ok: false, error: "team.badDate" };
  const [target] = await db().select({ role: Pr.role }).from(Pr).where(eq(Pr.id, adminId)).limit(1);
  if (target?.role !== "admin") return { ok: false, error: "common.notAllowed" };
  await db()
    .insert(G)
    .values(areas.map((area) => ({ adminId, area, expiresAt, grantedBy: me.id, note: note || null })))
    .onConflictDoUpdate({
      target: [G.adminId, G.area],
      set: { expiresAt, grantedBy: me.id, note: note || null, createdAt: now },
    });
  await audit(me.id, "admin.grant", "profile", adminId, {
    areas,
    until: expiresAt?.toISOString() ?? null,
    note: note || null,
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Super admin: take one area back from an admin. */
export async function revokeArea(adminId: string, area: string): Promise<AdminResult> {
  const me = await actionArea("team");
  if (!me) return { ok: false, error: "team.superOnly" };
  if (!uuid.safeParse(adminId).success || !(ADMIN_AREAS as readonly string[]).includes(area))
    return { ok: false, error: "common.notAllowed" };
  await db()
    .delete(G)
    .where(and(eq(G.adminId, adminId), eq(G.area, area)));
  await audit(me.id, "admin.revoke", "profile", adminId, { area });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Super admin: make an admin super, or not (never leaving the team without one). */
export async function setSuperAdmin(adminId: string, on: boolean): Promise<AdminResult> {
  const me = await actionArea("team");
  if (!me) return { ok: false, error: "team.superOnly" };
  if (!uuid.safeParse(adminId).success) return { ok: false, error: "common.notAllowed" };
  if (!on) {
    const [{ n } = { n: 0 }] = await db()
      .select({ n: sql<number>`count(*)::int` })
      .from(Pr)
      .where(and(eq(Pr.role, "admin"), eq(Pr.superAdmin, true), sql`${Pr.id} <> ${adminId}`));
    if (n === 0) return { ok: false, error: "team.lastSuper" };
  }
  const done = await db()
    .update(Pr)
    .set({ superAdmin: on })
    .where(and(eq(Pr.id, adminId), eq(Pr.role, "admin")))
    .returning({ id: Pr.id });
  if (done.length === 0) return { ok: false, error: "common.notAllowed" };
  await audit(me.id, on ? "admin.super" : "admin.unsuper", "profile", adminId);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Super admin: make someone with an account an admin (with no areas until given). */
export async function addAdmin(contact: string): Promise<AdminResult> {
  const me = await actionArea("team");
  if (!me) return { ok: false, error: "team.superOnly" };
  if (!(await rateLimit(`team-add:${me.id}`, 20, 3600))) return { ok: false, error: "common.tooMany" };
  const raw = contact.trim().slice(0, 120);
  if (raw.length < 5) return { ok: false, error: "team.notFound" };
  // The exact sign-in email only: phone numbers are typed by people and never verified, and a
  // pattern match ("_" in ilike) could pick a look-alike account that then looks like the teammate.
  if (!raw.includes("@")) return { ok: false, error: "team.notFound" };
  const found = await db()
    .select({ id: Pr.id, role: Pr.role })
    .from(Pr)
    .where(eq(sql`lower(${Pr.email})`, raw.toLowerCase()))
    .limit(2);
  const person = found.length === 1 ? found[0] : undefined;
  if (!person) return { ok: false, error: "team.notFound" };
  if (person.role === "admin") return { ok: false, error: "team.already" };
  await setRole(person.id, "admin");
  await audit(me.id, "user.role", "profile", person.id, { from: person.role, to: "admin" });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Super admin: someone stops being an admin (back to an owner account; areas and super taken away). */
export async function removeAdmin(adminId: string): Promise<AdminResult> {
  const me = await actionArea("team");
  if (!me) return { ok: false, error: "team.superOnly" };
  if (!uuid.safeParse(adminId).success) return { ok: false, error: "common.notAllowed" };
  if (adminId === me.id) return { ok: false, error: "manage.notYourself" };
  const [target] = await db()
    .select({ role: Pr.role, superAdmin: Pr.superAdmin })
    .from(Pr)
    .where(eq(Pr.id, adminId))
    .limit(1);
  if (target?.role !== "admin") return { ok: false, error: "common.notAllowed" };
  await db().delete(G).where(eq(G.adminId, adminId));
  await db().update(Pr).set({ superAdmin: false }).where(eq(Pr.id, adminId));
  await setRole(adminId, "owner");
  await audit(me.id, "user.role", "profile", adminId, { from: "admin", to: "owner" });
  revalidatePath("/", "layout");
  return { ok: true };
}
