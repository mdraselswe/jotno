import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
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
  /** A voice message's length in ms (null: not a voice message). */
  audioMs: number | null;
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
        .select({
          id: M.id,
          senderId: M.senderId,
          body: M.body,
          imagePath: M.imagePath,
          audioPath: M.audioPath,
          audioMs: M.audioMs,
          at: M.createdAt,
        })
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
      audioMs: m.audioPath ? (m.audioMs ?? 0) : null,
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

const SEEN = ["closed", "active"] as const;

/** One chat in a pet's health timeline (the owner's view). */
export interface PetVisit {
  id: string;
  at: Date;
  status: string;
  vetName: string;
  vetSlug: string;
  summary: string;
  followUp: boolean;
  rx: { diagnosis: string; writtenAt: Date; followUpDays: number | null } | null;
}

/** The owner's chats about this pet, newest first, with what each prescription said. */
export async function petVisits(ownerId: string, patientId: string): Promise<PetVisit[]> {
  const rows = await db()
    .select({
      c: C,
      vetName: schema.providers.displayName,
      vetSlug: schema.providers.slug,
      diagnosis: X.diagnosis,
      rxAt: X.updatedAt,
      rxDays: X.followUpDays,
    })
    .from(C)
    .innerJoin(schema.providers, eq(schema.providers.id, C.providerId))
    .leftJoin(X, eq(X.consultId, C.id))
    .where(and(eq(C.ownerId, ownerId), eq(C.patientId, patientId), inArray(C.status, [...SEEN])))
    .orderBy(desc(C.createdAt))
    .limit(30);
  return rows.map((r) => ({
    id: r.c.id,
    at: r.c.openedAt ?? r.c.createdAt,
    status: r.c.status,
    vetName: r.vetName,
    vetSlug: r.vetSlug,
    summary: r.c.summary,
    followUp: r.c.followUpOf !== null,
    rx:
      r.diagnosis !== null && r.rxAt !== null
        ? { diagnosis: r.diagnosis, writtenAt: r.rxAt, followUpDays: r.rxDays }
        : null,
  }));
}

/** An ended chat whose prescription's check-again day is near, with no follow-up booked yet. */
export interface FollowUpDue {
  id: string;
  petName: string | null;
  ownerName: string | null;
  /** When the prescription said to check again. */
  dueAt: Date;
  asked: boolean;
  /** The day has passed. */
  overdue: boolean;
}

/**
 * Vet: chats to check on again, from a week overdue to three days ahead,
 * soonest first. Gone once a follow-up is booked.
 */
export async function followUpsDue(providerId: string): Promise<FollowUpDue[]> {
  const due = sql<Date>`${X.updatedAt} + make_interval(days => ${X.followUpDays})`;
  const rows = await db()
    .select({
      id: C.id,
      petName: schema.patients.name,
      ownerName: schema.profiles.fullName,
      dueAt: due.mapWith((v: string | Date) => new Date(v)),
      askedAt: C.followUpAskedAt,
      overdue: sql<boolean>`${due} < now()`,
    })
    .from(C)
    .innerJoin(X, eq(X.consultId, C.id))
    .innerJoin(schema.profiles, eq(schema.profiles.id, C.ownerId))
    .leftJoin(schema.patients, eq(schema.patients.id, C.patientId))
    .where(
      and(
        eq(C.providerId, providerId),
        eq(C.status, "closed"),
        isNotNull(X.followUpDays),
        sql`${due} between now() - interval '7 days' and now() + interval '3 days'`,
        sql`not exists (select 1 from consults f where f.follow_up_of = ${C.id} and f.status in ('pending_payment', 'active', 'closed'))`,
      ),
    )
    .orderBy(asc(due))
    .limit(20);
  return rows.map((r) => ({
    id: r.id,
    petName: r.petName,
    ownerName: r.ownerName,
    dueAt: r.dueAt,
    asked: r.askedAt !== null,
    overdue: r.overdue,
  }));
}

/** A prescription another vet wrote for this pet (shared with the owner's consent). */
export interface SharedRx extends RxBrief {
  consultId: string;
  vetName: string;
}

/**
 * The vet of `consultId`: the pet's prescriptions from other vets, only when
 * the owner ticked "share" when booking this chat. Prescriptions only, never
 * the other chats' messages. Checked here, so a vet can't ask for another chat.
 */
export async function sharedHistory(consultId: string): Promise<SharedRx[]> {
  const [c] = await db()
    .select({ ownerId: C.ownerId, providerId: C.providerId, patientId: C.patientId, share: C.shareHistory })
    .from(C)
    .where(eq(C.id, consultId))
    .limit(1);
  if (!c?.share || !c.patientId) return [];
  const rows = await db()
    .select({ x: X, consultId: C.id, vetName: schema.providers.displayName })
    .from(X)
    .innerJoin(C, eq(C.id, X.consultId))
    .innerJoin(schema.providers, eq(schema.providers.id, C.providerId))
    .where(
      and(
        eq(C.ownerId, c.ownerId),
        eq(C.patientId, c.patientId),
        ne(C.providerId, c.providerId),
        inArray(C.status, [...SEEN]),
      ),
    )
    .orderBy(desc(X.updatedAt))
    .limit(10);
  return rows.flatMap((r) => {
    const brief = rxBrief(r.x);
    return brief ? [{ ...brief, consultId: r.consultId, vetName: r.vetName }] : [];
  });
}

/** The owner's pets that have a prescription from a vet other than `providerId` (worth sharing). */
export async function petsWithOtherRx(ownerId: string, providerId: string): Promise<string[]> {
  const rows = await db()
    .selectDistinct({ id: C.patientId })
    .from(X)
    .innerJoin(C, eq(C.id, X.consultId))
    .where(
      and(
        eq(C.ownerId, ownerId),
        isNotNull(C.patientId),
        ne(C.providerId, providerId),
        inArray(C.status, [...SEEN]),
      ),
    );
  return rows.flatMap((r) => (r.id ? [r.id] : []));
}
