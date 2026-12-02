import "server-only";
import { and, eq, gt, lt, ne, or } from "drizzle-orm";
import { business } from "@/config";
import { db, schema } from "@/infrastructure/db";
import { nextFeaturedStart } from "../featured-schedule";

const F = schema.featuredSlots;
/** Unpaid slots are parked here until payment lands (never counted). */
export const PARKED = new Date("2999-01-01T00:00:00Z");

/**
 * When a new featured pack for this vet would start: now if the district has
 * room for the whole pack, else the first day a place stays free (and never
 * before the vet's own listing ends, so a second pack extends the first).
 */
export async function featuredStart({
  providerId,
  districtId,
  days,
  exceptSlotId,
  now = new Date(),
}: {
  providerId: string;
  districtId: number;
  days: number;
  /** The slot being paid for (not counted against itself). */
  exceptSlotId?: string;
  now?: Date;
}): Promise<Date> {
  const rows = await db()
    .select({ providerId: F.providerId, districtId: F.districtId, startsAt: F.startsAt, endsAt: F.endsAt })
    .from(F)
    .where(
      and(
        gt(F.endsAt, now),
        lt(F.startsAt, PARKED),
        or(eq(F.districtId, districtId), eq(F.providerId, providerId)),
        exceptSlotId ? ne(F.id, exceptSlotId) : undefined,
      ),
    );
  const inDistrict = rows.filter((r) => r.districtId === districtId);
  const ownEnd = rows
    .filter((r) => r.providerId === providerId)
    .reduce<Date | null>((end, r) => (!end || r.endsAt > end ? r.endsAt : end), null);
  return nextFeaturedStart(inDistrict, { now, days, max: business.featured.maxPerDistrict, after: ownEnd });
}
