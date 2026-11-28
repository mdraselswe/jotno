import "server-only";
import { and, eq, inArray, lt, ne, sql } from "drizzle-orm";
import { ROUTES } from "@/config/routes";
import { notify } from "@/features/notifications/server";
import { db, schema } from "@/infrastructure/db";
import { storage } from "@/infrastructure/storage";
import { localeHref } from "@/lib/locale-href";
import { LIMITS } from "../rules";

const A = schema.adoptionPosts;
const DAY = 86_400_000;

/**
 * Daily: closes posts past their 30 days (and tells the owner they can renew),
 * then deletes the photos of posts that ended a week ago (a month for posts an
 * admin hid, so a report can still be checked). Photos borrowed from a pet
 * profile stay. Idempotent.
 */
export async function runAdoptionJobs(): Promise<{ expired: number; photosCleared: number }> {
  const expired = await db()
    .update(A)
    .set({ status: "closed", endedAt: new Date() })
    .where(and(eq(A.status, "available"), lt(A.expiresAt, sql`now()`)))
    .returning({ id: A.id, ownerId: A.ownerId, name: A.name });

  if (expired.length > 0) {
    const owners = await db()
      .select({ id: schema.profiles.id, locale: schema.profiles.locale })
      .from(schema.profiles)
      .where(
        inArray(
          schema.profiles.id,
          expired.map((p) => p.ownerId),
        ),
      );
    const localeOf = new Map(owners.map((o) => [o.id, o.locale]));
    for (const post of expired) {
      const locale = localeOf.get(post.ownerId) ?? "bn";
      const bn = locale === "bn";
      await notify(post.ownerId, "adoption.expired", {
        title: bn ? `${post.name}-এর পোস্টের মেয়াদ শেষ` : `${post.name}'s post has ended`,
        body: bn
          ? 'এখনো ঘর না পেলে আরও ৩০ দিনের জন্য আবার চালু করুন। ঘর পেয়ে গেলে "ঘর পেয়েছে" চাপুন।'
          : 'Still looking for a home? Put it up for another 30 days. Found one? Tap "Found a home".',
        url: localeHref(locale, ROUTES.myAdoptions),
        tag: `adopt-${post.id}`,
      });
    }
  }

  const now = Date.now();
  const stale = await db()
    .select({ id: A.id, photoPaths: A.photoPaths })
    .from(A)
    .where(
      and(
        ne(A.status, "available"),
        sql`cardinality(${A.photoPaths}) > 0`,
        sql`${A.endedAt} < case when ${A.status} = 'hidden'
          then ${new Date(now - 30 * DAY).toISOString()}::timestamptz
          else ${new Date(now - LIMITS.keepPhotosDays * DAY).toISOString()}::timestamptz end`,
      ),
    )
    .limit(200);
  for (const post of stale) {
    await storage
      .remove(
        "media",
        post.photoPaths.filter((p) => p.startsWith("adoption/")),
      )
      .catch(() => undefined);
    await db()
      .update(A)
      .set({ photoPaths: sql`'{}'::text[]` })
      .where(eq(A.id, post.id));
  }
  return { expired: expired.length, photosCleared: stale.length };
}
