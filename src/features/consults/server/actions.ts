"use server";

import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { business } from "@/config";
import { publicEnv } from "@/config/env";
import { adminConsultPath, chatPath } from "@/config/routes";
import { actionViewer } from "@/features/auth/server";
import { notify, notifyAdmins } from "@/features/notifications/server";
import { beginPayment, quoteCoupon, releaseCoupon, reserveCoupon } from "@/features/payments/server";
import { ownsUpload, storedUploadFits } from "@/features/uploads/server";
import { translator, type MessageKey } from "@/i18n";
import { db, schema } from "@/infrastructure/db";
import { audit, rateLimit } from "@/infrastructure/db/helpers";
import { storage } from "@/infrastructure/storage";
import { localeHref } from "@/lib/locale-href";
import { commissionFor } from "@/features/payments";
import { ownerCanSend } from "@/features/quick";
import { maxPointsFor } from "@/features/referrals";
import { chatCommissionBps, pointsOf, spendPoints } from "@/features/referrals/server";
import { followUpBlock, followUpHref, mayAskFollowUp } from "../follow-up";
import { followUpCommission, offerFor } from "../follow-up-price";
import { followUpQuoteFor } from "./follow-up-queries";

/** Postgres refused a duplicate (error 23505), possibly wrapped by Drizzle. */
const isUniqueViolation = (e: unknown): boolean => {
  const code = (x: unknown) => (typeof x === "object" && x !== null && "code" in x ? x.code : undefined);
  return (
    code(e) === "23505" || (typeof e === "object" && e !== null && "cause" in e && code(e.cause) === "23505")
  );
};
import { canSend } from "../rules";
import { endOpenCalls } from "./call-store";
import { adminCanRead, participant } from "./participant";
import { toChatMessage, type ChatMessage } from "./queries";

const C = schema.consults;
const M = schema.messages;
export type ConsultResult = { ok: true } | { ok: false; error: MessageKey };

const startSchema = z.object({
  patientId: z.uuid().nullable(),
  summary: z.string().trim().min(10).max(1000),
  /** Private chat uploads to show the vet first (paths from requestUpload). */
  photos: z.array(z.string()).max(business.consult.intakePhotos).default([]),
  /** Pay part of Jotno's commission with points. */
  usePoints: z.boolean().default(false),
  /** The earlier chat (same vet and pet) this one follows up. */
  followUpOf: z.uuid().nullable().default(null),
  /** Let this vet see the pet's prescriptions from other vets. */
  shareHistory: z.boolean().default(false),
  /** If this vet can't, an equal vet (same fee or less) may take the chat without asking. */
  autoReassign: z.boolean().default(false),
  /** The vet's own discount code (not with points or a follow-up's lower price). */
  coupon: z.string().trim().max(24).nullable().default(null),
});

/** The price of a chat with this vet for this owner (a follow-up may be at the vet's lower price). */
async function chatPrice(
  ownerId: string,
  vet: { id: string; fee: number; profileId: string },
  followUpOf: string | null,
): Promise<{ fee: number; commission: number; discounted: boolean }> {
  const quote = followUpOf ? await followUpQuoteFor(followUpOf, vet.fee) : null;
  const fee = quote?.fee ?? vet.fee;
  // Owners a vet invited pay the same fee, but Jotno takes less (the vet keeps more).
  const usual = commissionFor(fee, await chatCommissionBps(ownerId, vet.profileId));
  // Jotno keeps a minimum from every follow-up.
  const commission = followUpOf ? followUpCommission(fee, usual, business.consult.followUp) : usual;
  return { fee, commission, discounted: quote?.discounted ?? false };
}

export type CouponPreview =
  { ok: true; code: string; discount: number; pay: number } | { ok: false; error: MessageKey };

/** Owner, booking: checks a vet's code and shows what it takes off (nothing is held yet). */
export async function previewCoupon(
  providerId: string,
  code: string,
  followUpOf: string | null,
  usePoints: boolean,
): Promise<CouponPreview> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  if (!z.uuid().safeParse(providerId).success) return { ok: false, error: "coupon.notFound" };
  if (followUpOf !== null && !z.uuid().safeParse(followUpOf).success)
    return { ok: false, error: "coupon.notFound" };
  if (!(await rateLimit(`coupon:${viewer.id}`, 30, 3600))) return { ok: false, error: "common.tooMany" };
  const [vet] = await db()
    .select({
      id: schema.providers.id,
      fee: schema.providers.consultFee,
      profileId: schema.providers.profileId,
    })
    .from(schema.providers)
    .where(eq(schema.providers.id, providerId))
    .limit(1);
  if (!vet) return { ok: false, error: "coupon.notFound" };
  const price = await chatPrice(viewer.id, vet, followUpOf);
  const q = await quoteCoupon({
    providerId: vet.id,
    ownerId: viewer.id,
    code,
    fee: price.fee,
    commission: price.commission,
    usePoints,
    followUpPrice: price.discounted,
  });
  if (!q.ok) return q;
  return { ok: true, code: q.code, discount: q.discount, pay: price.fee - q.discount };
}

/** Creates a consult awaiting payment and sends the owner to the gateway. */
export async function startConsult(
  locale: string,
  providerId: string,
  input: z.input<typeof startSchema>,
): Promise<ConsultResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "consult.summaryShort" };
  if (!parsed.data.photos.every((p) => ownsUpload(p, "chat", viewer.id)))
    return { ok: false, error: "common.notAllowed" };
  if (!(await rateLimit(`consult:${viewer.id}`, 10, 3600))) return { ok: false, error: "common.tooMany" };

  const [vet] = await db()
    .select({
      id: schema.providers.id,
      fee: schema.providers.consultFee,
      status: schema.providers.status,
      profileId: schema.providers.profileId,
      name: schema.providers.displayName,
      isDemo: schema.providers.isDemo,
      followUpFee: schema.providers.followUpFee,
      followUpDays: schema.providers.followUpDays,
    })
    .from(schema.providers)
    .where(eq(schema.providers.id, providerId))
    .limit(1);
  if (!vet || vet.status !== "verified" || vet.profileId === viewer.id)
    return { ok: false, error: "common.notAllowed" };
  // Demo vets are for the preview only: never take real money for them.
  if (vet.isDemo && !publicEnv.NEXT_PUBLIC_DEMO) return { ok: false, error: "common.notAllowed" };

  if (parsed.data.patientId) {
    const [pet] = await db()
      .select({ id: schema.patients.id })
      .from(schema.patients)
      .where(and(eq(schema.patients.id, parsed.data.patientId), eq(schema.patients.ownerId, viewer.id)))
      .limit(1);
    if (!pet) return { ok: false, error: "common.notAllowed" };
  }

  if (parsed.data.followUpOf) {
    const [parent] = await db().select().from(C).where(eq(C.id, parsed.data.followUpOf)).limit(1);
    const block = parent
      ? followUpBlock(parent, { ownerId: viewer.id, providerId: vet.id, patientId: parsed.data.patientId })
      : "notOwner";
    if (block) return { ok: false, error: block === "otherPet" ? "followup.samePet" : "common.notAllowed" };
  }

  // A follow-up may be at the vet's lower price (locked on the earlier chat).
  const policy = business.consult.followUp;
  const { fee, commission, discounted } = await chatPrice(viewer.id, vet, parsed.data.followUpOf);
  // A vet's code comes out of the vet's share; one saving at a time (not with points or the lower price).
  let coupon: { couponId: string; discount: number } | null = null;
  if (parsed.data.coupon) {
    const q = await quoteCoupon({
      providerId: vet.id,
      ownerId: viewer.id,
      code: parsed.data.coupon,
      fee,
      commission,
      usePoints: parsed.data.usePoints,
      followUpPrice: discounted,
    });
    if (!q.ok) return q;
    if (!(await reserveCoupon(q.couponId))) return { ok: false, error: "coupon.usedUp" };
    coupon = q;
  }
  // Points come out of Jotno's commission: not on the lower follow-up price.
  const wanted =
    parsed.data.usePoints && !discounted && !coupon
      ? maxPointsFor(commission, business.referral.commissionSpendBps, (await pointsOf(viewer.id)).available)
      : 0;
  // The lower follow-up price this chat will offer, locked now (a lower-price follow-up offers none).
  const offer = discounted ? null : offerFor({ consultFee: vet.fee, ...vet }, policy);
  let consult: { id: string } | undefined;
  try {
    [consult] = await db()
      .insert(C)
      .values({
        ownerId: viewer.id,
        providerId: vet.id,
        patientId: parsed.data.patientId,
        fee,
        commission,
        summary: parsed.data.summary,
        followUpOf: parsed.data.followUpOf,
        shareHistory: parsed.data.shareHistory && parsed.data.patientId !== null,
        autoReassign: parsed.data.autoReassign,
        couponId: coupon?.couponId ?? null,
        discount: coupon?.discount ?? 0,
        discounted,
        offerFee: offer?.fee ?? null,
        offerDays: offer?.days ?? null,
      })
      .returning({ id: C.id });
  } catch (e) {
    await releaseCoupon(coupon?.couponId ?? null);
    // Two lower-price follow-ups of one chat at once (consults_one_discount_uq).
    if (isUniqueViolation(e)) return { ok: false, error: "followup.used" };
    throw e;
  }
  if (!consult) {
    await releaseCoupon(coupon?.couponId ?? null);
    return { ok: false, error: "common.genericError" };
  }
  const pointsUsed = wanted > 0 && (await spendPoints(viewer.id, wanted, "consult", consult.id)) ? wanted : 0;
  if (pointsUsed > 0) await db().update(C).set({ pointsUsed }).where(eq(C.id, consult.id));
  // The photos open the chat, so the vet sees them with the summary.
  if (parsed.data.photos.length > 0)
    await db()
      .insert(schema.messages)
      .values(
        parsed.data.photos.map((imagePath) => ({ consultId: consult.id, senderId: viewer.id, imagePath })),
      );

  const url = await beginPayment({
    userId: viewer.id,
    purpose: "consult",
    refId: consult.id,
    amount: fee - pointsUsed * 100 - (coupon?.discount ?? 0),
    productName: `Jotno chat consult: ${vet.name}`,
    customer: {
      name: viewer.fullName ?? "Jotno user",
      email: viewer.email ?? "noreply@jotnocare.com",
      phone: viewer.phone ?? "01700000000",
    },
    locale,
  });
  redirect(url as never);
}

const voice = business.consult.voice;
const messageSchema = z
  .object({
    body: z.string().trim().max(4000).optional(),
    imagePath: z.string().max(200).nullable().optional(),
    /** A voice message: its stored path and length (a little over the limit allows for timer drift). */
    audio: z
      .object({
        path: z.string().max(200),
        ms: z
          .number()
          .int()
          .min(voice.minSeconds * 1000)
          .max(voice.maxSeconds * 1000 + 2000),
      })
      .nullable()
      .optional(),
  })
  // A voice message stands alone: no text or photo with it.
  .refine((m) => !m.audio || (!m.body && !m.imagePath));

export async function sendMessage(
  locale: string,
  consultId: string,
  input: z.input<typeof messageSchema>,
): Promise<{ ok: true; message: ChatMessage } | { ok: false; error: MessageKey }> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  const parsed = messageSchema.safeParse(input);
  if (!parsed.success || (!parsed.data.body && !parsed.data.imagePath && !parsed.data.audio))
    return { ok: false, error: "common.genericError" };
  if (parsed.data.audio && !voice.enabled) return { ok: false, error: "common.notAllowed" };
  const p = await participant(consultId, viewer.id);
  if (!p) return { ok: false, error: "common.notAllowed" };
  if (!canSend(p.c, p.role))
    return { ok: false, error: p.c.handoffAt ? "switch.handedOff" : "consult.closedNote" };
  if (p.role === "owner" && p.c.kind === "quick" && p.c.openedAt) {
    const [{ n } = { n: 0 }] = await db()
      .select({ n: sql<number>`count(*)::int` })
      .from(M)
      .where(
        and(eq(M.consultId, consultId), eq(M.senderId, viewer.id), sql`${M.createdAt} > ${p.c.openedAt}`),
      );
    if (!ownerCanSend("quick", Number(n), business.quick.ownerMessages))
      return { ok: false, error: "quick.followUpsUsed" };
  }
  if (parsed.data.imagePath && !ownsUpload(parsed.data.imagePath, "chat", viewer.id))
    return { ok: false, error: "common.notAllowed" };
  if (parsed.data.audio && !ownsUpload(parsed.data.audio.path, "chatVoice", viewer.id))
    return { ok: false, error: "common.notAllowed" };
  if (!(await rateLimit(`msg:${viewer.id}`, 120, 600))) return { ok: false, error: "common.tooMany" };
  // The upload URL was signed for the type and size the browser declared; check what it stored.
  if (parsed.data.audio && !(await storedUploadFits("chatVoice", parsed.data.audio.path)))
    return { ok: false, error: "chatui.voice.failed" };
  // The vet's first reply claims the chat in one conditional update: it can't
  // land while the owner moves the chat to another vet (that needs no reply).
  if (p.role === "vet" && !p.c.firstReplyAt) {
    const [claimed] = await db()
      .update(C)
      .set({ firstReplyAt: new Date() })
      .where(and(eq(C.id, consultId), eq(C.status, "active"), isNull(C.firstReplyAt), isNull(C.handoffAt)))
      .returning({ id: C.id });
    if (!claimed) {
      const [now] = await db().select({ status: C.status }).from(C).where(eq(C.id, consultId)).limit(1);
      if (now?.status !== "active")
        return { ok: false, error: now?.status === "transferred" ? "switch.movedVet" : "consult.closedNote" };
    }
  }

  const [message] = await db()
    .insert(M)
    .values({
      consultId,
      senderId: viewer.id,
      body: parsed.data.body || null,
      imagePath: parsed.data.imagePath ?? null,
      audioPath: parsed.data.audio?.path ?? null,
      audioMs: parsed.data.audio?.ms ?? null,
    })
    .returning();
  if (!message) return { ok: false, error: "common.genericError" };

  await db()
    .update(schema.providers)
    .set({ lastSeenAt: new Date() })
    .where(eq(schema.providers.profileId, p.vetProfileId));

  const to = p.role === "vet" ? p.c.ownerId : p.vetProfileId;
  const recent = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(M)
    .where(
      and(
        eq(M.consultId, consultId),
        eq(M.senderId, viewer.id),
        sql`${M.createdAt} > now() - interval '2 minutes'`,
      ),
    );
  // One push per burst of messages, not one per line.
  if (Number(recent[0]?.n ?? 0) <= 1) {
    await notify(to, "consult.message", {
      title: viewer.fullName ?? "Jotno",
      body: parsed.data.body?.slice(0, 120) ?? (parsed.data.audio ? "🎤" : "📷"),
      url: localeHref(locale, chatPath(consultId)),
      tag: `consult-${consultId}`,
    });
  }
  return { ok: true, message: toChatMessage(message) };
}

export async function markRead(consultId: string): Promise<void> {
  const viewer = await actionViewer();
  if (!viewer) return;
  const p = await participant(consultId, viewer.id);
  if (!p) return;
  await db()
    .update(M)
    .set({ readAt: new Date() })
    .where(and(eq(M.consultId, consultId), isNull(M.readAt), ne(M.senderId, viewer.id)));
}

/** Short-lived URL for a chat photo (private bucket), for participants only. */
export async function chatImageUrl(messageId: string): Promise<string | null> {
  return chatFileUrl(messageId, "image");
}

/** Short-lived URL for a voice message (private bucket), for participants only. */
export async function chatAudioUrl(messageId: string): Promise<string | null> {
  return chatFileUrl(messageId, "audio");
}

async function chatFileUrl(messageId: string, file: "image" | "audio"): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/.test(messageId)) return null;
  const viewer = await actionViewer();
  if (!viewer) return null;
  const [m] = await db()
    .select({ consultId: M.consultId, path: file === "image" ? M.imagePath : M.audioPath })
    .from(M)
    .where(eq(M.id, messageId))
    .limit(1);
  if (!m?.path) return null;
  const p = await participant(m.consultId, viewer.id);
  // Admins only while they hold a logged reading grant for this consult.
  if (!p && !(viewer.role === "admin" && (await adminCanRead(viewer.id, m.consultId)))) return null;
  return storage.signedUrl(m.path, 600);
}

/** The vet ends the consult early (after answering). */
export async function closeConsult(locale: string, consultId: string): Promise<ConsultResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  const p = await participant(consultId, viewer.id);
  if (!p || p.role !== "vet" || p.c.status !== "active" || !p.c.firstReplyAt)
    return { ok: false, error: "common.notAllowed" };
  const now = new Date();
  await db()
    .update(C)
    .set({ status: "closed", closedAt: now, closeReason: "vet" })
    .where(eq(C.id, consultId));
  // The vet's earning becomes available now.
  await db()
    .update(schema.ledgerEntries)
    .set({ availableAt: now })
    .where(and(eq(schema.ledgerEntries.refId, consultId), eq(schema.ledgerEntries.kind, "vet_payable")));
  await endOpenCalls(consultId, "consult_closed");
  await db().insert(M).values({ consultId, senderId: null, body: "system:closed" });
  await notify(p.c.ownerId, "consult.closed", {
    title: locale === "bn" ? "চ্যাট শেষ হয়েছে" : "Chat closed",
    body: locale === "bn" ? "রিভিউ দিয়ে অন্যদের সাহায্য করুন।" : "Leave a review to help others.",
    url: localeHref(locale, chatPath(consultId)),
    tag: `consult-${consultId}`,
  });
  revalidatePath(localeHref(locale, chatPath(consultId)));
  return { ok: true };
}

/** The vet asks the owner to book a follow-up of an ended chat (once per chat). */
export async function requestFollowUp(locale: string, consultId: string): Promise<ConsultResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  const p = await participant(consultId, viewer.id);
  if (!p || p.role !== "vet" || !mayAskFollowUp(p.c, new Date(), business.consult.followUp.maxDays))
    return { ok: false, error: "common.notAllowed" };
  if (!(await rateLimit(`fu-ask:${viewer.id}`, 30, 3600))) return { ok: false, error: "common.tooMany" };
  const [asked] = await db()
    .update(C)
    .set({ followUpAskedAt: new Date() })
    .where(and(eq(C.id, consultId), isNull(C.followUpAskedAt)))
    .returning({ id: C.id });
  if (!asked) return { ok: true };
  await db().insert(M).values({ consultId, senderId: null, body: "system:followup:asked" });
  const [vet] = await db()
    .select({ slug: schema.providers.slug })
    .from(schema.providers)
    .where(eq(schema.providers.id, p.c.providerId))
    .limit(1);
  // In the owner's language, not the vet's.
  const [owner] = await db()
    .select({ locale: schema.profiles.locale })
    .from(schema.profiles)
    .where(eq(schema.profiles.id, p.c.ownerId))
    .limit(1);
  const ownerLocale = owner?.locale ?? locale;
  const tr = translator(ownerLocale);
  await notify(p.c.ownerId, "consult.followUpAsked", {
    title: tr("followup.nAskTitle"),
    body: tr("followup.nAskBody", { name: p.vetName }),
    url: vet ? followUpHref(ownerLocale, vet.slug, consultId) : localeHref(ownerLocale, chatPath(consultId)),
    tag: `consult-${consultId}`,
  });
  revalidatePath(localeHref(locale, chatPath(consultId)));
  return { ok: true };
}

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  body: z.string().trim().max(1000).optional(),
});

export async function leaveReview(
  locale: string,
  consultId: string,
  input: z.input<typeof reviewSchema>,
): Promise<ConsultResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "common.genericError" };
  const p = await participant(consultId, viewer.id);
  if (!p || p.role !== "owner" || !p.c.firstReplyAt || p.c.status === "refunded")
    return { ok: false, error: "common.notAllowed" };
  const inserted = await db()
    .insert(schema.reviews)
    .values({
      consultId,
      ownerId: viewer.id,
      providerId: p.c.providerId,
      rating: parsed.data.rating,
      body: parsed.data.body || null,
    })
    .onConflictDoNothing()
    .returning({ id: schema.reviews.id });
  if (inserted.length > 0) {
    await db()
      .update(schema.providers)
      .set({
        ratingSum: sql`${schema.providers.ratingSum} + ${parsed.data.rating}`,
        ratingCount: sql`${schema.providers.ratingCount} + 1`,
      })
      .where(eq(schema.providers.id, p.c.providerId));
  }
  revalidatePath(localeHref(locale, chatPath(consultId)));
  return { ok: true };
}

const reportSchema = z.object({ reason: z.string().trim().min(10).max(1000) });

/**
 * The owner or the vet reports a problem with this consult (rude, no real
 * advice, payment issue…). The team gets a notification and may then read the
 * conversation, with the reason logged.
 */
export async function reportConsult(consultId: string, reason: string): Promise<ConsultResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  const parsed = reportSchema.safeParse({ reason });
  if (!parsed.success) return { ok: false, error: "monitor.reportShort" };
  const p = await participant(consultId, viewer.id);
  if (!p) return { ok: false, error: "common.notAllowed" };
  if (!(await rateLimit(`report:${viewer.id}`, 10, 3600))) return { ok: false, error: "common.tooMany" };
  await db()
    .insert(schema.reports)
    .values({ reporterId: viewer.id, entity: "consult", entityId: consultId, reason: parsed.data.reason });
  await audit(viewer.id, "report.create", "consult", consultId, { role: p.role });
  await notifyAdmins("admin.consultReport", {
    title: "Consult reported",
    body: parsed.data.reason.slice(0, 120),
    url: adminConsultPath(consultId),
    tag: `consult-report-${consultId}`,
  });
  return { ok: true };
}
