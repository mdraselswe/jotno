"use server";

import { and, count, eq, gt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { business } from "@/config";
import { ROUTES } from "@/config/routes";
import { actionViewer } from "@/features/auth/server";
import type { MessageKey } from "@/i18n";
import { db, schema } from "@/infrastructure/db";
import { audit, rateLimit } from "@/infrastructure/db/helpers";
import { localeHref } from "@/lib/locale-href";
import { toPoisha } from "@/lib/money";
import { couponInputError, normalCode, type CouponInputError } from "../coupon";
import { vetPastOwners } from "./coupons";

const K = schema.vetCoupons;
export type CouponActionResult = { ok: true } | { ok: false; error: MessageKey };

const INPUT_ERROR: Record<CouponInputError, MessageKey> = {
  code: "coupon.err.code",
  value: "coupon.err.value",
  percent: "coupon.err.percent",
  days: "coupon.err.days",
  uses: "coupon.err.uses",
};

const createSchema = z.object({
  code: z.string().max(24),
  kind: z.enum(["amount", "percent"]),
  /** Taka off, or a percent off. */
  value: z.number().positive().max(1_000_000),
  days: z.number().int(),
  maxUses: z.number().int(),
  /** Only this owner (someone who chatted with the vet), or anyone with the code. */
  ownerId: z.uuid().nullable(),
});

async function myVet(profileId: string) {
  const [v] = await db()
    .select({ id: schema.providers.id, fee: schema.providers.consultFee, status: schema.providers.status })
    .from(schema.providers)
    .where(eq(schema.providers.profileId, profileId))
    .limit(1);
  return v?.status === "verified" ? v : null;
}

/** Vet: a new discount code for their own chats (paid from their share). */
export async function createVetCoupon(
  locale: string,
  input: z.input<typeof createSchema>,
): Promise<CouponActionResult> {
  if (!business.vetCoupon.enabled) return { ok: false, error: "common.notAllowed" };
  const viewer = await actionViewer(["vet"]);
  if (!viewer) return { ok: false, error: "common.notAllowed" };
  const vet = await myVet(viewer.id);
  if (!vet) return { ok: false, error: "featured.verifiedOnly" };
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "coupon.err.value" };
  if (!(await rateLimit(`coupon-make:${viewer.id}`, 30, 3600))) return { ok: false, error: "common.tooMany" };
  const d = parsed.data;
  const code = normalCode(d.code);
  const value = d.kind === "amount" ? (toPoisha(d.value) ?? 0) : Math.round(d.value * 100);
  const bad = couponInputError(
    { code, kind: d.kind, value, days: d.days, maxUses: d.maxUses },
    vet.fee,
    business.vetCoupon,
  );
  if (bad) return { ok: false, error: INPUT_ERROR[bad] };
  if (d.ownerId && !(await vetPastOwners(vet.id)).some((o) => o.id === d.ownerId))
    return { ok: false, error: "common.notAllowed" };
  const [live] = await db()
    .select({ n: count() })
    .from(K)
    .where(and(eq(K.providerId, vet.id), eq(K.active, true), gt(K.expiresAt, new Date())));
  if (Number(live?.n ?? 0) >= business.vetCoupon.perVet) return { ok: false, error: "coupon.err.tooMany" };
  const made = await db()
    .insert(K)
    .values({
      providerId: vet.id,
      code,
      kind: d.kind,
      value,
      ownerId: d.ownerId,
      expiresAt: new Date(Date.now() + d.days * 86_400_000),
      maxUses: d.maxUses,
    })
    .onConflictDoNothing()
    .returning({ id: K.id });
  if (made.length === 0) return { ok: false, error: "coupon.err.taken" };
  await audit(viewer.id, "coupon.create", "vet_coupon", made[0]?.id ?? null, {
    code,
    kind: d.kind,
    value,
    forOne: d.ownerId !== null,
  });
  revalidatePath(localeHref(locale, ROUTES.vetPromote));
  return { ok: true };
}

/** Vet: stop (or restart) one of their codes. Chats already booked keep their price. */
export async function setVetCouponActive(
  locale: string,
  couponId: string,
  active: boolean,
): Promise<CouponActionResult> {
  const viewer = await actionViewer(["vet"]);
  if (!viewer) return { ok: false, error: "common.notAllowed" };
  if (!z.uuid().safeParse(couponId).success) return { ok: false, error: "common.notAllowed" };
  const vet = await myVet(viewer.id);
  if (!vet) return { ok: false, error: "featured.verifiedOnly" };
  const done = await db()
    .update(K)
    .set({ active })
    .where(and(eq(K.id, couponId), eq(K.providerId, vet.id)))
    .returning({ id: K.id });
  if (done.length === 0) return { ok: false, error: "common.notAllowed" };
  await audit(viewer.id, active ? "coupon.resume" : "coupon.stop", "vet_coupon", couponId);
  revalidatePath(localeHref(locale, ROUTES.vetPromote));
  return { ok: true };
}
