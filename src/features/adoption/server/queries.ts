import "server-only";
import { and, count, desc, eq, gt, inArray, sql, type SQL } from "drizzle-orm";
import { areaName, districtName } from "@/content/places";
import { db, schema } from "@/infrastructure/db";
import { mediaUrl } from "@/infrastructure/storage";

const A = schema.adoptionPosts;
export const PAGE_SIZE = 12;

type Row = typeof A.$inferSelect;
export type AdoptionStatus = Row["status"];

/** A post as a card in a list (never the contact number). */
export interface AdoptionCardData {
  id: string;
  name: string;
  speciesId: number;
  breedId: number | null;
  sex: Row["sex"];
  birthDate: string | null;
  vaccinated: boolean;
  neutered: boolean;
  districtId: number;
  areaId: number | null;
  photoUrl: string | null;
  status: AdoptionStatus;
  createdAt: Date;
  expiresAt: Date;
}

/** The public page of a post: everything but the contact number. */
export interface AdoptionView extends AdoptionCardData {
  description: string;
  photoUrls: string[];
  ownerId: string;
  interestCount: number;
  endedAt: Date | null;
}

const cardCols = {
  id: A.id,
  name: A.name,
  speciesId: A.speciesId,
  breedId: A.breedId,
  sex: A.sex,
  birthDate: A.birthDate,
  vaccinated: A.vaccinated,
  neutered: A.neutered,
  districtId: A.districtId,
  areaId: A.areaId,
  photoPaths: A.photoPaths,
  status: A.status,
  createdAt: A.createdAt,
  expiresAt: A.expiresAt,
};

const toCard = ({ photoPaths, ...r }: Pick<Row, keyof typeof cardCols>): AdoptionCardData => ({
  ...r,
  photoUrl: mediaUrl(photoPaths[0]),
});

/** Up and not past its 30 days (the daily job closes those, this covers the hours in between). */
const live = () => and(eq(A.status, "available"), gt(A.expiresAt, sql`now()`));

export async function listAdoptions(input: {
  speciesId?: number | null;
  districtId?: number | null;
  page?: number;
}): Promise<{ items: AdoptionCardData[]; total: number }> {
  const conds: (SQL | undefined)[] = [live()];
  if (input.speciesId) conds.push(eq(A.speciesId, input.speciesId));
  if (input.districtId) conds.push(eq(A.districtId, input.districtId));
  const where = and(...conds);
  const page = Math.max(1, Math.min(input.page ?? 1, 30));
  const [rows, [total]] = await Promise.all([
    db()
      .select(cardCols)
      .from(A)
      .where(where)
      .orderBy(desc(A.createdAt))
      .limit(page * PAGE_SIZE),
    db().select({ n: count() }).from(A).where(where),
  ]);
  return { items: rows.map(toCard), total: Number(total?.n ?? 0) };
}

/** The newest open posts (home page). */
export async function latestAdoptions(n: number): Promise<AdoptionCardData[]> {
  const rows = await db().select(cardCols).from(A).where(live()).orderBy(desc(A.createdAt)).limit(n);
  return rows.map(toCard);
}

/**
 * A post's public page, or null when it doesn't exist or was taken down
 * (`includeHidden` for admins checking a report). Ended posts still show, without contact.
 */
export async function getAdoption(id: string, includeHidden = false): Promise<AdoptionView | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const [row] = await db().select().from(A).where(eq(A.id, id)).limit(1);
  if (!row || (row.status === "hidden" && !includeHidden)) return null;
  return {
    ...toCard(row),
    description: row.description,
    photoUrls: row.photoPaths.flatMap((p) => mediaUrl(p) ?? []),
    ownerId: row.ownerId,
    interestCount: row.interestCount,
    endedAt: row.endedAt,
  };
}

/** One of the owner's own posts, with everything (the edit form). */
export async function getOwnAdoption(ownerId: string, id: string): Promise<Row | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const [row] = await db()
    .select()
    .from(A)
    .where(and(eq(A.id, id), eq(A.ownerId, ownerId)))
    .limit(1);
  return row ?? null;
}

export interface MyAdoption extends AdoptionCardData {
  interestCount: number;
  endedAt: Date | null;
  hasPhotos: boolean;
}

/** The owner's posts, newest first (hidden ones too, so they know). */
export async function myAdoptions(ownerId: string): Promise<MyAdoption[]> {
  const rows = await db()
    .select({ ...cardCols, interestCount: A.interestCount, endedAt: A.endedAt })
    .from(A)
    .where(eq(A.ownerId, ownerId))
    .orderBy(desc(A.createdAt))
    .limit(50);
  return rows.map((r) => ({
    ...toCard(r),
    interestCount: r.interestCount,
    endedAt: r.endedAt,
    hasPhotos: r.photoPaths.length > 0,
  }));
}

/** Open posts per pet profile of this owner, so the pet page can link to its post. */
export async function openPostForPet(ownerId: string, patientId: string): Promise<string | null> {
  const [row] = await db()
    .select({ id: A.id })
    .from(A)
    .where(and(eq(A.ownerId, ownerId), eq(A.patientId, patientId), inArray(A.status, ["available"])))
    .limit(1);
  return row?.id ?? null;
}

/** Live post ids for the sitemap. */
export async function liveAdoptionIds(): Promise<{ id: string; updatedAt: Date }[]> {
  return db()
    .select({ id: A.id, updatedAt: A.updatedAt })
    .from(A)
    .where(and(live(), eq(A.isDemo, false)))
    .orderBy(desc(A.createdAt))
    .limit(500);
}

/** "Mirpur, Dhaka" (or just the district) in the page language. */
export async function placeLabel(districtId: number, areaId: number | null, locale: string): Promise<string> {
  const district = districtName(districtId, locale) ?? "";
  const area = await areaName(areaId, locale);
  return area ? `${area}, ${district}` : district;
}
