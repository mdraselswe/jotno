import type { Route } from "next";
import { consultStartPath } from "@/config/routes";
import { localeHref } from "@/lib/locale-href";

/**
 * Follow-up chats: a new paid chat linked to an earlier one with the same vet
 * and pet, so both sides see what was said and prescribed before. Plain data
 * and rules (no I/O). Times are UTC Dates.
 */

/** The booking page for a follow-up of `consultId` with this vet. */
export const followUpHref = (locale: string, vetSlug: string, consultId: string) =>
  `${localeHref(locale, consultStartPath(vetSlug))}/?followUp=${consultId}` as Route;

export interface FollowUpParent {
  ownerId: string;
  providerId: string;
  patientId: string | null;
  status: "pending_payment" | "active" | "closed" | "refunded" | "cancelled" | "transferred";
  firstReplyAt: Date | null;
}

export type FollowUpBlock = "notOwner" | "notClosed" | "noReply" | "otherVet" | "otherPet";

/**
 * Why this owner can't book a follow-up of `parent` with this vet and pet, or
 * null when they can. Only a chat that ended after the vet answered counts
 * (never a refunded one), and a follow-up stays with the same vet and pet.
 */
export function followUpBlock(
  parent: FollowUpParent,
  next: { ownerId: string; providerId: string; patientId: string | null },
): FollowUpBlock | null {
  if (parent.ownerId !== next.ownerId) return "notOwner";
  if (parent.status !== "closed") return "notClosed";
  if (!parent.firstReplyAt) return "noReply";
  if (parent.providerId !== next.providerId) return "otherVet";
  // The pet may have been removed since (patientId set null): then any choice is fine.
  if (parent.patientId && parent.patientId !== next.patientId) return "otherPet";
  return null;
}

/**
 * The vet may ask the owner for a follow-up: the chat ended after they answered,
 * not too long ago, and they haven't asked yet.
 */
export function mayAskFollowUp(
  c: { status: string; firstReplyAt: Date | null; closedAt: Date | null; followUpAskedAt: Date | null },
  now: Date,
  maxDays: number,
): boolean {
  return (
    c.status === "closed" &&
    c.firstReplyAt !== null &&
    c.closedAt !== null &&
    c.followUpAskedAt === null &&
    now.getTime() - c.closedAt.getTime() <= maxDays * 86_400_000
  );
}

/** The owner may start a follow-up of this chat now (same checks, before choosing anything). */
export function canFollowUp(parent: FollowUpParent, ownerId: string): boolean {
  return (
    followUpBlock(parent, { ownerId, providerId: parent.providerId, patientId: parent.patientId }) === null
  );
}
