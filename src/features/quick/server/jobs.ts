import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { business, site } from "@/config";
import { quickRequestPath, ROUTES } from "@/config/routes";
import { notify, notifyAdmins } from "@/features/notifications/server";
import { translator } from "@/i18n";
import { db, schema } from "@/infrastructure/db";
import { localeHref } from "@/lib/locale-href";
import { repushQuick } from "./pool";

const Q = schema.quickRequests;

const waited = (minutes: number) => sql`${Q.openedAt} <= now() - make_interval(mins => ${minutes})`;

async function ownerLocale(ownerId: string): Promise<string> {
  const [owner] = await db()
    .select({ locale: schema.profiles.locale })
    .from(schema.profiles)
    .where(eq(schema.profiles.id, ownerId))
    .limit(1);
  return owner?.locale ?? site.i18n.defaultLocale;
}

/**
 * Every few minutes (cron), for quick-help questions nobody has answered:
 * after a while one more push to vets (and the team is told), a little later
 * the owner may put the money toward a full chat with a vet online now, and
 * at the end it becomes a credit (a free next question; the owner may take
 * the money back instead). Each step happens once. Idempotent.
 */
export async function runQuickJobs(): Promise<{ repushed: number; offered: number; credited: number }> {
  const repushed = await db()
    .update(Q)
    .set({ repushedAt: new Date() })
    .where(and(eq(Q.status, "open"), isNull(Q.repushedAt), waited(business.quick.repushMinutes)))
    .returning({ id: Q.id, ownerId: Q.ownerId, summary: Q.summary });
  for (const r of repushed) {
    const told = await repushQuick(r);
    await notifyAdmins("quick.waiting", {
      title: `Quick help waiting ${business.quick.repushMinutes} minutes`,
      body: `${r.summary.slice(0, 100)} · pushed again to ${told} vets`,
      url: ROUTES.adminConsults,
      tag: `quick-wait-${r.id}`,
    });
  }

  const offered = await db()
    .update(Q)
    .set({ convertOfferedAt: new Date() })
    .where(and(eq(Q.status, "open"), isNull(Q.convertOfferedAt), waited(business.quick.convertMinutes)))
    .returning({ id: Q.id, ownerId: Q.ownerId });
  for (const r of offered) {
    const locale = await ownerLocale(r.ownerId);
    const t = translator(locale);
    await notify(r.ownerId, "quick.convertOffer", {
      title: t("quick.pushConvertTitle"),
      body: t("quick.pushConvertBody"),
      url: localeHref(locale, quickRequestPath(r.id)),
      tag: `quick-${r.id}`,
    });
  }

  const credited = await db()
    .update(Q)
    .set({ status: "credited" })
    .where(and(eq(Q.status, "open"), waited(business.quick.answerMinutes)))
    .returning({ id: Q.id, ownerId: Q.ownerId });
  for (const r of credited) {
    const locale = await ownerLocale(r.ownerId);
    const t = translator(locale);
    await notify(r.ownerId, "quick.credited", {
      title: t("quick.pushCreditTitle"),
      body: t("quick.pushCreditBody"),
      url: localeHref(locale, quickRequestPath(r.id)),
      tag: `quick-${r.id}`,
    });
  }
  return { repushed: repushed.length, offered: offered.length, credited: credited.length };
}
