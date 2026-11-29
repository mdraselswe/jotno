import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, or } from "drizzle-orm";
import { business } from "@/config";
import type { RxItem } from "@/infrastructure/db/schema";
import { db, schema } from "@/infrastructure/db";
import { canFollowUp } from "../follow-up";
import { followUpQuote, type FollowUpQuote } from "../follow-up-price";

const C = schema.consults;
const M = schema.messages;
const X = schema.prescriptions;

/** Statuses that hold a chat's one lower-price follow-up (refunded or cancelled give it back). */
const HOLDS_DISCOUNT = ["pending_payment", "active", "closed"] as const;

/** What a follow-up of `parentId` costs now with a vet whose chat fee is `vetFee`. */
export async function followUpQuoteFor(
  parentId: string,
  vetFee: number,
  now = new Date(),
): Promise<FollowUpQuote> {
  const [row] = await db()
    .select({
      closedAt: C.closedAt,
      offerFee: C.offerFee,
      offerDays: C.offerDays,
      rxAt: X.updatedAt,
      rxDays: X.followUpDays,
    })
    .from(C)
    .leftJoin(X, eq(X.consultId, C.id))
    .where(eq(C.id, parentId))
    .limit(1);
  if (!row) return { fee: vetFee, discounted: false, until: null };
  const [used] = await db()
    .select({ id: C.id })
    .from(C)
    .where(and(eq(C.followUpOf, parentId), eq(C.discounted, true), inArray(C.status, [...HOLDS_DISCOUNT])))
    .limit(1);
  return followUpQuote(
    {
      closedAt: row.closedAt,
      offerFee: row.offerFee,
      offerDays: row.offerDays,
      rx: row.rxAt ? { writtenAt: row.rxAt, followUpDays: row.rxDays } : null,
      discountUsed: Boolean(used),
    },
    vetFee,
    now,
    business.consult.followUp,
  );
}

/** What a prescription said, short (for history cards). */
export interface RxBrief {
  writtenAt: Date;
  diagnosis: string;
  items: RxItem[];
  advice: string | null;
  followUpDays: number | null;
}

const rxBrief = (x: typeof X.$inferSelect | null | undefined): RxBrief | null =>
  x
    ? {
        writtenAt: x.updatedAt,
        diagnosis: x.diagnosis,
        items: x.items,
        advice: x.advice,
        followUpDays: x.followUpDays,
      }
    : null;

/** The chat a follow-up booking continues, if this owner may follow it up. */
export interface FollowUpStart {
  id: string;
  providerId: string;
  patientId: string | null;
  petName: string | null;
  endedAt: Date;
  summary: string;
  diagnosis: string | null;
}

export async function followUpStart(parentId: string, ownerId: string): Promise<FollowUpStart | null> {
  if (!/^[0-9a-f-]{36}$/.test(parentId)) return null;
  const [row] = await db()
    .select({ c: C, petName: schema.patients.name, diagnosis: X.diagnosis })
    .from(C)
    .leftJoin(schema.patients, eq(schema.patients.id, C.patientId))
    .leftJoin(X, eq(X.consultId, C.id))
    .where(eq(C.id, parentId))
    .limit(1);
  if (!row || !canFollowUp(row.c, ownerId)) return null;
  return {
    id: row.c.id,
    providerId: row.c.providerId,
    patientId: row.c.patientId,
    petName: row.petName,
    endedAt: row.c.closedAt ?? row.c.createdAt,
    summary: row.c.summary,
    diagnosis: row.diagnosis,
  };
}

/** The vet's slug when this owner may book a follow-up of the chat now (else null). */
export async function followUpVetSlug(consultId: string, ownerId: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/.test(consultId)) return null;
  const [row] = await db()
    .select({ c: C, slug: schema.providers.slug, status: schema.providers.status })
    .from(C)
    .innerJoin(schema.providers, eq(schema.providers.id, C.providerId))
    .where(eq(C.id, consultId))
    .limit(1);
  return row && row.status === "verified" && canFollowUp(row.c, ownerId) ? row.slug : null;
}

/** When a chat started (opened, else booked). */
export async function consultStartedAt(id: string): Promise<Date | null> {
  const [row] = await db()
    .select({ openedAt: C.openedAt, createdAt: C.createdAt })
    .from(C)
    .where(eq(C.id, id))
    .limit(1);
  return row ? (row.openedAt ?? row.createdAt) : null;
}

/** One line of the earlier chat, for the read-only view inside a follow-up. */
export interface EarlierMessage {
  id: string;
  /** "owner" | "vet" (system lines are left out). */
  from: "owner" | "vet";
  body: string | null;
  hasImage: boolean;
  at: Date;
}

/** The earlier chat a follow-up continues: the case, the prescription, the messages. */
export interface PreviousChat {
  id: string;
  startedAt: Date;
  endedAt: Date | null;
  summary: string;
  rx: RxBrief | null;
  messages: EarlierMessage[];
}

/**
 * The chat `consultId` follows up. Only for its two participants: a follow-up is
 * always between the same owner and vet, so they were both in the earlier one.
 * `withMessages` false (the admin view) leaves the conversation out.
 */
export async function previousChat(parentId: string, withMessages: boolean): Promise<PreviousChat | null> {
  const [row] = await db()
    .select({ c: C, x: X })
    .from(C)
    .leftJoin(X, eq(X.consultId, C.id))
    .where(eq(C.id, parentId))
    .limit(1);
  if (!row) return null;
  const messages = withMessages
    ? await db()
        .select({ id: M.id, senderId: M.senderId, body: M.body, imagePath: M.imagePath, at: M.createdAt })
        .from(M)
        .where(and(eq(M.consultId, parentId), isNotNull(M.senderId)))
        .orderBy(asc(M.createdAt))
    : [];
  return {
    id: row.c.id,
    startedAt: row.c.openedAt ?? row.c.createdAt,
    endedAt: row.c.closedAt,
    summary: row.c.summary,
    rx: rxBrief(row.x),
    messages: messages.map((m) => ({
      id: m.id,
      from: m.senderId === row.c.ownerId ? "owner" : "vet",
      body: m.body,
      hasImage: m.imagePath !== null,
      at: m.at,
    })),
  };
}

/** An earlier chat with this vet, for the vet's "Previous visits" list. */
export interface PastVisit {
  id: string;
  at: Date;
  summary: string;
  diagnosis: string | null;
  followUpDays: number | null;
}

/**
 * The vet's own earlier chats with this owner about this pet (newest first).
 * Never other vets' chats: those need the owner's consent (shared history).
 */
export async function pastVisits(c: {
  id: string;
  providerId: string;
  ownerId: string;
  patientId: string | null;
}): Promise<PastVisit[]> {
  const rows = await db()
    .select({ c: C, diagnosis: X.diagnosis, followUpDays: X.followUpDays })
    .from(C)
    .leftJoin(X, eq(X.consultId, C.id))
    .where(
      and(
        eq(C.providerId, c.providerId),
        eq(C.ownerId, c.ownerId),
        ne(C.id, c.id),
        inArray(C.status, ["closed", "active"]),
        c.patientId ? eq(C.patientId, c.patientId) : isNull(C.patientId),
      ),
    )
    .orderBy(desc(C.createdAt))
    .limit(8);
  return rows.map((r) => ({
    id: r.c.id,
    at: r.c.openedAt ?? r.c.createdAt,
    summary: r.c.summary,
    diagnosis: r.diagnosis,
    followUpDays: r.followUpDays,
  }));
}

/** The chat this one follows up, and the follow-ups booked from it (admin view). */
export async function followUpChain(id: string) {
  const [row] = await db().select({ parent: C.followUpOf }).from(C).where(eq(C.id, id)).limit(1);
  const parentAt = row?.parent ? await consultStartedAt(row.parent) : null;
  const children = await followUpsOf(id);
  return {
    parent: row?.parent && parentAt ? { id: row.parent, at: parentAt } : null,
    children,
  };
}

/** The follow-ups booked from this chat (paid or waiting for payment), newest first. */
export async function followUpsOf(consultId: string) {
  return db()
    .select({ id: C.id, status: C.status, createdAt: C.createdAt })
    .from(C)
    .where(
      and(
        eq(C.followUpOf, consultId),
        or(eq(C.status, "active"), eq(C.status, "closed"), eq(C.status, "pending_payment")),
      ),
    )
    .orderBy(desc(C.createdAt));
}
