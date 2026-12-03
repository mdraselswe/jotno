import "server-only";
import { and, desc, eq, inArray, lt, ne, sql } from "drizzle-orm";
import type { RxItem } from "@/infrastructure/db/schema";
import { db, schema } from "@/infrastructure/db";
import type { Viewer } from "@/features/auth/server";
import { adminCanRead, participant } from "./participant";

export interface RxProduct {
  id: string;
  slug: string;
  nameEn: string;
  nameBn: string;
  unit: string | null;
  price: number;
  inStock: boolean;
}

export interface PrescriptionView {
  consultId: string;
  role: "owner" | "vet" | "admin";
  writtenAt: Date;
  updatedAt: Date;
  diagnosis: string;
  items: (RxItem & { product: RxProduct | null })[];
  advice: string | null;
  followUpDays: number | null;
  vet: {
    displayName: string;
    title: string | null;
    qualifications: string | null;
    registrationBody: string;
    registrationNo: string | null;
    clinicName: string | null;
    address: string | null;
    phonePublic: string | null;
  };
  ownerName: string | null;
  pet: {
    name: string;
    speciesId: number | null;
    breedId: number | null;
    sex: string | null;
    birthDate: string | null;
    weightGrams: number | null;
  } | null;
  summary: string;
  /** A follow-up: when the earlier visit was, and its reference. */
  followUpOf: { at: Date; ref: string } | null;
}

/** The prescription data the vet can edit (or null when none yet). Vet only. */
export async function rxForVet(consultId: string, vetId: string) {
  const p = await participant(consultId, vetId);
  if (!p || p.role !== "vet") return null;
  const [x] = await db()
    .select()
    .from(schema.prescriptions)
    .where(eq(schema.prescriptions.consultId, consultId))
    .limit(1);
  return x ?? null;
}

/** For the two people in the consult, or an admin holding a logged reading grant. */
export async function getPrescription(consultId: string, viewer: Viewer): Promise<PrescriptionView | null> {
  if (!/^[0-9a-f-]{36}$/.test(consultId)) return null;
  const p = await participant(consultId, viewer.id);
  const role =
    p?.role ?? (viewer.role === "admin" && (await adminCanRead(viewer, consultId)) ? "admin" : null);
  if (!role) return null;

  const [row] = await db()
    .select({
      x: schema.prescriptions,
      c: schema.consults,
      v: schema.providers,
      ownerName: schema.profiles.fullName,
    })
    .from(schema.prescriptions)
    .innerJoin(schema.consults, eq(schema.consults.id, schema.prescriptions.consultId))
    .innerJoin(schema.providers, eq(schema.providers.id, schema.prescriptions.providerId))
    .leftJoin(schema.profiles, eq(schema.profiles.id, schema.consults.ownerId))
    .where(eq(schema.prescriptions.consultId, consultId))
    .limit(1);
  if (!row) return null;

  const ids = row.x.items.map((i) => i.productId).filter((x): x is string => Boolean(x));
  const parentId = row.c.followUpOf;
  const [products, pets, parents] = await Promise.all([
    ids.length
      ? db()
          .select({
            id: schema.products.id,
            slug: schema.products.slug,
            nameEn: schema.products.nameEn,
            nameBn: schema.products.nameBn,
            unit: schema.products.unit,
            price: schema.products.price,
            stock: schema.products.stock,
            active: schema.products.active,
          })
          .from(schema.products)
          .where(inArray(schema.products.id, ids))
      : Promise.resolve([]),
    row.x.patientId
      ? db().select().from(schema.patients).where(eq(schema.patients.id, row.x.patientId)).limit(1)
      : Promise.resolve([]),
    parentId
      ? db()
          .select({ openedAt: schema.consults.openedAt, createdAt: schema.consults.createdAt })
          .from(schema.consults)
          .where(eq(schema.consults.id, parentId))
          .limit(1)
      : Promise.resolve([]),
  ]);
  const parent = parents[0];
  const byId = new Map(
    products
      .filter((pr) => pr.active)
      .map((pr) => [
        pr.id,
        {
          id: pr.id,
          slug: pr.slug,
          nameEn: pr.nameEn,
          nameBn: pr.nameBn,
          unit: pr.unit,
          price: pr.price,
          inStock: pr.stock > 0,
        },
      ]),
  );
  const pet = pets[0];
  return {
    consultId,
    role,
    writtenAt: row.x.createdAt,
    updatedAt: row.x.updatedAt,
    diagnosis: row.x.diagnosis,
    items: row.x.items.map((i) => ({ ...i, product: (i.productId && byId.get(i.productId)) || null })),
    advice: row.x.advice,
    followUpDays: row.x.followUpDays,
    vet: {
      displayName: row.v.displayName,
      title: row.v.title,
      qualifications: row.v.qualifications,
      registrationBody: row.v.registrationBody,
      registrationNo: row.v.registrationNo,
      clinicName: row.v.clinicName,
      address: row.v.address,
      phonePublic: row.v.phonePublic,
    },
    ownerName: row.ownerName,
    pet: pet
      ? {
          name: pet.name,
          speciesId: pet.speciesId,
          breedId: pet.breedId,
          sex: pet.sex,
          birthDate: pet.birthDate,
          weightGrams: pet.weightGrams,
        }
      : null,
    summary: row.c.summary,
    followUpOf:
      parentId && parent
        ? { at: parent.openedAt ?? parent.createdAt, ref: parentId.slice(0, 8).toUpperCase() }
        : null,
  };
}

/** An earlier prescription the vet can copy medicines from. */
export interface PreviousRx {
  at: Date;
  diagnosis: string;
  items: RxItem[];
}

/**
 * The vet's latest earlier prescription for this pet (the chat this one follows
 * up first), so a follow-up can start from the same medicines. Vet only.
 */
export async function previousRxForVet(
  c: { id: string; providerId: string; patientId: string | null; followUpOf: string | null; createdAt: Date },
  vetId: string,
): Promise<PreviousRx | null> {
  if (!c.patientId) return null;
  const p = await participant(c.id, vetId);
  if (!p || p.role !== "vet") return null;
  const X = schema.prescriptions;
  const C = schema.consults;
  const [row] = await db()
    .select({ at: X.updatedAt, diagnosis: X.diagnosis, items: X.items })
    .from(X)
    .innerJoin(C, eq(C.id, X.consultId))
    .where(
      and(
        eq(C.providerId, c.providerId),
        eq(C.patientId, c.patientId),
        ne(C.id, c.id),
        lt(C.createdAt, c.createdAt),
      ),
    )
    .orderBy(desc(c.followUpOf ? sql`${C.id} = ${c.followUpOf}` : sql`false`), desc(X.updatedAt))
    .limit(1);
  return row && row.items.length > 0 ? row : null;
}

/** What the public check page shows: enough to match a printed prescription, nothing medical. */
export interface PrescriptionCheck {
  consultId: string;
  updatedAt: Date;
  items: { name: string; dose: string; frequency: string; days?: number | null }[];
  vet: {
    displayName: string;
    qualifications: string | null;
    registrationBody: string;
    registrationNo: string | null;
    /** Only while the vet is listed (verified), for a link to the profile. */
    slug: string | null;
  };
  pet: { name: string; speciesId: number | null; breedId: number | null } | null;
}

/**
 * The prescription behind a QR code, for anyone holding the paper (a pharmacy).
 * The consult id is a random UUID, so the code can't be guessed; the diagnosis,
 * advice and the owner are left out.
 */
export async function getPrescriptionCheck(consultId: string): Promise<PrescriptionCheck | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(consultId)) return null;
  const [row] = await db()
    .select({ x: schema.prescriptions, v: schema.providers })
    .from(schema.prescriptions)
    .innerJoin(schema.providers, eq(schema.providers.id, schema.prescriptions.providerId))
    .where(eq(schema.prescriptions.consultId, consultId))
    .limit(1);
  if (!row) return null;
  const [pet] = row.x.patientId
    ? await db()
        .select({
          name: schema.patients.name,
          speciesId: schema.patients.speciesId,
          breedId: schema.patients.breedId,
        })
        .from(schema.patients)
        .where(eq(schema.patients.id, row.x.patientId))
        .limit(1)
    : [];
  return {
    consultId,
    updatedAt: row.x.updatedAt,
    items: row.x.items.map((i) => ({ name: i.name, dose: i.dose, frequency: i.frequency, days: i.days })),
    vet: {
      displayName: row.v.displayName,
      qualifications: row.v.qualifications,
      registrationBody: row.v.registrationBody,
      registrationNo: row.v.registrationNo,
      slug: row.v.status === "verified" ? row.v.slug : null,
    },
    pet: pet ?? null,
  };
}
