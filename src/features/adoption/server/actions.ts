"use server";

import { and, count, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { adoptPath, ROUTES } from "@/config/routes";
import { actionViewer } from "@/features/auth/server";
import { phoneSchema } from "@/features/auth";
import { notify, notifyAdmins } from "@/features/notifications/server";
import { ownsUpload } from "@/features/uploads/server";
import type { MessageKey } from "@/i18n";
import { db, schema } from "@/infrastructure/db";
import { audit, rateLimit } from "@/infrastructure/db/helpers";
import { storage } from "@/infrastructure/storage";
import { dhakaDay } from "@/lib/dhaka";
import { localeHref } from "@/lib/locale-href";
import {
  adoptionInputSchema,
  findForbidden,
  isLive,
  LIMITS,
  plausibleBirthDate,
  RULES_VERSION,
  type AdoptionInput,
} from "../rules";

const A = schema.adoptionPosts;
const I = schema.adoptionInterests;
const DAY = 86_400_000;

export type AdoptionResult = { ok: true } | { ok: false; error: MessageKey };
export type ContactResult =
  { ok: true; phone: string; onWhatsapp: boolean; name: string } | { ok: false; error: MessageKey };

const uuid = z.uuid();
const isOwnAdoptionPhoto = (path: string) => path.startsWith("adoption/");

/** Checks a post's input; the cleaned values to store, or why not. */
async function cleanInput(
  input: AdoptionInput,
  viewerId: string,
): Promise<{ ok: true; values: Omit<typeof A.$inferInsert, "ownerId" | "expiresAt"> } | AdoptionResult> {
  const parsed = adoptionInputSchema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    if (field === "pledge") return { ok: false, error: "adopt.err.pledge" };
    if (field === "photoPaths") return { ok: false, error: "adopt.err.photos" };
    if (field === "speciesId") return { ok: false, error: "adopt.err.species" };
    if (field === "description") return { ok: false, error: "adopt.err.description" };
    return { ok: false, error: "adopt.err.invalid" };
  }
  const v = parsed.data;
  const phone = phoneSchema.safeParse(v.contactPhone);
  if (!phone.success) return { ok: false, error: "adopt.err.phone" };
  const forbidden = findForbidden(`${v.name}\n${v.description}`);
  if (forbidden === "money") return { ok: false, error: "adopt.err.money" };
  if (forbidden === "phone") return { ok: false, error: "adopt.err.phoneInText" };
  if (!plausibleBirthDate(v.birthDate, dhakaDay(new Date())))
    return { ok: false, error: "adopt.err.invalid" };
  // A photo from the pet's profile is fine too (it is never deleted with the post).
  if (!v.photoPaths.every((p) => ownsUpload(p, "adoption", viewerId) || ownsUpload(p, "pet", viewerId))) {
    return { ok: false, error: "common.notAllowed" };
  }
  if (v.areaId !== null) {
    const { AREAS } = await import("@/content/geo-areas");
    if (!AREAS.some((a) => a.id === v.areaId && a.d === v.districtId))
      return { ok: false, error: "adopt.err.invalid" };
  }
  if (v.patientId) {
    const [pet] = await db()
      .select({ id: schema.patients.id })
      .from(schema.patients)
      .where(and(eq(schema.patients.id, v.patientId), eq(schema.patients.ownerId, viewerId)))
      .limit(1);
    if (!pet) return { ok: false, error: "common.notAllowed" };
  }
  return {
    ok: true,
    values: {
      patientId: v.patientId,
      name: v.name,
      speciesId: v.speciesId,
      breedId: v.breedId,
      sex: v.sex,
      birthDate: v.birthDate,
      vaccinated: v.vaccinated,
      neutered: v.neutered,
      districtId: v.districtId,
      areaId: v.areaId,
      description: v.description,
      photoPaths: [...new Set(v.photoPaths)],
      contactPhone: phone.data,
      onWhatsapp: v.onWhatsapp,
      pledgedAt: new Date(),
      rulesVersion: RULES_VERSION,
    },
  };
}

function refresh(id?: string) {
  revalidatePath("/[locale]/adopt", "page");
  revalidatePath("/[locale]", "page");
  if (id) revalidatePath("/[locale]/adopt/[id]", "page");
}

/** Owner: puts up a free adoption post (with the pledge), then opens it. */
export async function createAdoption(locale: string, input: AdoptionInput): Promise<AdoptionResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  const clean = await cleanInput(input, viewer.id);
  if (!("values" in clean)) return clean;
  const [open] = await db()
    .select({ n: count() })
    .from(A)
    .where(and(eq(A.ownerId, viewer.id), eq(A.status, "available")));
  if (Number(open?.n ?? 0) >= LIMITS.openPostsMax) return { ok: false, error: "adopt.err.tooManyOpen" };
  if (!(await rateLimit(`adopt:post:${viewer.id}`, 5, 86_400))) return { ok: false, error: "common.tooMany" };
  const [row] = await db()
    .insert(A)
    .values({ ...clean.values, ownerId: viewer.id, expiresAt: new Date(Date.now() + LIMITS.days * DAY) })
    .returning({ id: A.id });
  if (!row) return { ok: false, error: "common.genericError" };
  await audit(viewer.id, "adoption.create", "adoption", row.id, { rulesVersion: RULES_VERSION });
  refresh();
  redirect(localeHref(locale, adoptPath(row.id)));
}

/** Owner: changes an open post (the pledge again). Photos taken off are deleted. */
export async function updateAdoption(
  locale: string,
  id: string,
  input: AdoptionInput,
): Promise<AdoptionResult> {
  const viewer = await actionViewer();
  if (!viewer || !uuid.safeParse(id).success) return { ok: false, error: "common.notAllowed" };
  const [post] = await db()
    .select({ status: A.status, photoPaths: A.photoPaths })
    .from(A)
    .where(and(eq(A.id, id), eq(A.ownerId, viewer.id)))
    .limit(1);
  // A post an admin took down, or one that found a home, can't be changed (as on the edit page).
  if (!post || post.status === "hidden" || post.status === "adopted")
    return { ok: false, error: "common.notAllowed" };
  const clean = await cleanInput(input, viewer.id);
  if (!("values" in clean)) return clean;
  if (!(await rateLimit(`adopt:edit:${viewer.id}`, 30, 3600))) return { ok: false, error: "common.tooMany" };
  await db().update(A).set(clean.values).where(eq(A.id, id));
  const kept = new Set(clean.values.photoPaths);
  await storage
    .remove(
      "media",
      post.photoPaths.filter((p) => !kept.has(p) && isOwnAdoptionPhoto(p)),
    )
    .catch(() => undefined);
  await audit(viewer.id, "adoption.update", "adoption", id, { rulesVersion: RULES_VERSION });
  refresh(id);
  redirect(localeHref(locale, adoptPath(id)));
}

/** Owner: the pet found a home, the post is taken down, or put up again for another 30 days. */
export async function setAdoptionStatus(
  id: string,
  next: "adopted" | "closed" | "renew",
): Promise<AdoptionResult> {
  const viewer = await actionViewer();
  if (!viewer || !uuid.safeParse(id).success) return { ok: false, error: "common.notAllowed" };
  const [post] = await db()
    .select({ status: A.status, photoPaths: A.photoPaths, expiresAt: A.expiresAt })
    .from(A)
    .where(and(eq(A.id, id), eq(A.ownerId, viewer.id)))
    .limit(1);
  if (!post || post.status === "hidden") return { ok: false, error: "common.notAllowed" };
  if (next === "renew") {
    if (post.status === "adopted") return { ok: false, error: "common.notAllowed" };
    if (post.photoPaths.length === 0) return { ok: false, error: "adopt.err.renewPhotos" };
    const [open] = await db()
      .select({ n: count() })
      .from(A)
      .where(and(eq(A.ownerId, viewer.id), eq(A.status, "available")));
    if (post.status !== "available" && Number(open?.n ?? 0) >= LIMITS.openPostsMax)
      return { ok: false, error: "adopt.err.tooManyOpen" };
    await db()
      .update(A)
      .set({ status: "available", endedAt: null, expiresAt: new Date(Date.now() + LIMITS.days * DAY) })
      .where(eq(A.id, id));
  } else {
    // Adopted: from an open or closed post (a home found after the 30 days). Closed: only an open one.
    const allowed = next === "adopted" ? post.status !== "adopted" : post.status === "available";
    if (!allowed) return { ok: false, error: "common.notAllowed" };
    await db().update(A).set({ status: next, endedAt: new Date() }).where(eq(A.id, id));
  }
  await audit(viewer.id, `adoption.${next}`, "adoption", id);
  refresh(id);
  return { ok: true };
}

/** Owner: deletes a post and its own photos (not a photo borrowed from the pet profile). */
export async function deleteAdoption(locale: string, id: string): Promise<AdoptionResult> {
  const viewer = await actionViewer();
  if (!viewer || !uuid.safeParse(id).success) return { ok: false, error: "common.notAllowed" };
  const [row] = await db()
    .delete(A)
    .where(and(eq(A.id, id), eq(A.ownerId, viewer.id), sql`${A.status} <> 'hidden'`))
    .returning({ photoPaths: A.photoPaths });
  if (!row) return { ok: false, error: "common.notAllowed" };
  await storage.remove("media", row.photoPaths.filter(isOwnAdoptionPhoto)).catch(() => undefined);
  await audit(viewer.id, "adoption.delete", "adoption", id);
  refresh(id);
  redirect(localeHref(locale, ROUTES.myAdoptions));
}

/**
 * Signed-in person who accepted the adopter's pledge: the contact number.
 * Never part of the page HTML, so it isn't cached or indexed. The first time
 * per person and post it counts as interest and tells the owner.
 */
export async function revealContact(id: string, pledge: boolean): Promise<ContactResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  if (!uuid.safeParse(id).success) return { ok: false, error: "common.notAllowed" };
  if (pledge !== true) return { ok: false, error: "adopt.err.adopterPledge" };
  const [post] = await db()
    .select({
      ownerId: A.ownerId,
      name: A.name,
      status: A.status,
      expiresAt: A.expiresAt,
      phone: A.contactPhone,
      onWhatsapp: A.onWhatsapp,
      ownerLocale: schema.profiles.locale,
    })
    .from(A)
    .innerJoin(schema.profiles, eq(schema.profiles.id, A.ownerId))
    .where(eq(A.id, id))
    .limit(1);
  if (!post || !isLive(post, new Date())) return { ok: false, error: "adopt.err.notLive" };
  if (post.ownerId === viewer.id)
    return { ok: true, phone: post.phone, onWhatsapp: post.onWhatsapp, name: post.name };
  // Enough for a real search; stops someone collecting numbers.
  if (!(await rateLimit(`adopt:contact:${viewer.id}`, 15, 86_400)))
    return { ok: false, error: "common.tooMany" };
  const added = await db()
    .insert(I)
    .values({ postId: id, userId: viewer.id, rulesVersion: RULES_VERSION })
    .onConflictDoNothing()
    .returning({ postId: I.postId });
  if (added.length > 0) {
    await db()
      .update(A)
      .set({ interestCount: sql`${A.interestCount} + 1` })
      .where(eq(A.id, id));
    const bn = post.ownerLocale === "bn";
    await notify(post.ownerId, "adoption.interest", {
      title: bn ? `${post.name}-এর জন্য একজন আগ্রহী` : `Someone is interested in ${post.name}`,
      body: bn
        ? "তিনি আপনার নম্বর দেখেছেন। যোগাযোগ করলে ভালো করে জেনে-বুঝে তারপর দিন।"
        : "They can now see your number. If they get in touch, get to know them well before you hand over.",
      url: localeHref(post.ownerLocale, ROUTES.myAdoptions),
      tag: `adopt-${id}`,
    });
  }
  return { ok: true, phone: post.phone, onWhatsapp: post.onWhatsapp, name: post.name };
}

const reportSchema = z.object({
  id: z.uuid(),
  reason: z.enum(["money", "wrong", "unsafe", "other"]),
  note: z.string().trim().max(300),
});

/**
 * Anyone signed in: reports a post. After reports from three different
 * people an open post is taken down until an admin looks.
 */
export async function reportAdoption(input: z.input<typeof reportSchema>): Promise<AdoptionResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "adopt.err.invalid" };
  const { id, reason, note } = parsed.data;
  if (!(await rateLimit(`report:${viewer.id}`, 10, 3600))) return { ok: false, error: "common.tooMany" };
  const [already] = await db()
    .select({ id: schema.reports.id })
    .from(schema.reports)
    .where(
      and(
        eq(schema.reports.entity, "adoption"),
        eq(schema.reports.entityId, id),
        eq(schema.reports.reporterId, viewer.id),
      ),
    )
    .limit(1);
  if (already) return { ok: true };
  const [post] = await db()
    .update(A)
    .set({ reportCount: sql`${A.reportCount} + 1` })
    .where(and(eq(A.id, id), sql`${A.ownerId} <> ${viewer.id}`))
    .returning({ reportCount: A.reportCount, status: A.status, name: A.name });
  if (!post) return { ok: false, error: "common.notAllowed" };
  const labels = {
    money: "Asks for money",
    wrong: "Wrong or fake",
    unsafe: "Unsafe or cruel",
    other: "Other",
  };
  await db()
    .insert(schema.reports)
    .values({
      reporterId: viewer.id,
      entity: "adoption",
      entityId: id,
      reason: note ? `${labels[reason]}: ${note}` : labels[reason],
    });
  await audit(viewer.id, "report.create", "adoption", id, { reason });
  if (post.status === "available" && post.reportCount >= LIMITS.autoHideReports) {
    await db().update(A).set({ status: "hidden", endedAt: new Date() }).where(eq(A.id, id));
    await audit(null, "adoption.autoHide", "adoption", id, { reports: post.reportCount });
    await notifyAdmins("adoption.autoHidden", {
      title: "Adoption post taken down",
      body: `${post.name}: ${post.reportCount} reports. Check it in Reports.`,
      url: localeHref("en", ROUTES.adminReports),
      tag: `adopt-hidden-${id}`,
    });
    refresh(id);
  }
  return { ok: true };
}
