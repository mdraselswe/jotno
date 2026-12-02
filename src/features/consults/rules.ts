/**
 * Consult (paid chat) rules as plain functions. Times are UTC Dates.
 *
 * Life of a consult:
 *   pending_payment ──paid──▶ active ──24h or vet closes──▶ closed
 *          │                    ├──vet silent (window)─▶ refunded (full, automatic)
 *          │                    └──no reply yet: owner switches / vet hands off─▶ transferred
 *          │                         (a new chat with the other vet; the money moves with it)
 *          └──payment fails / owner cancels──▶ cancelled
 */
export type ConsultStatus =
  "pending_payment" | "active" | "closed" | "refunded" | "cancelled" | "transferred";

export interface ConsultTimes {
  status: ConsultStatus;
  openedAt: Date | null;
  firstReplyAt: Date | null;
  closesAt: Date | null;
  /** The owner chose to wait longer: no automatic refund before this. */
  refundAfter?: Date | null;
}

export interface ConsultPolicy {
  /** How long a paid chat stays open. */
  openHours: number;
  /** If the vet doesn't answer within this, the owner gets a full refund. */
  replyWindowMinutes: number;
}

const MINUTE = 60_000;

export function closesAt(openedAt: Date, policy: ConsultPolicy): Date {
  return new Date(openedAt.getTime() + policy.openHours * 60 * MINUTE);
}

/** When the automatic refund happens if the vet still hasn't replied (the owner may have pushed it later). */
export function refundDeadline(
  c: Pick<ConsultTimes, "openedAt" | "refundAfter">,
  replyWindowMinutes: number,
): Date | null {
  if (!c.openedAt) return null;
  const usual = c.openedAt.getTime() + replyWindowMinutes * MINUTE;
  return new Date(Math.max(usual, c.refundAfter?.getTime() ?? 0));
}

/** Active, the vet never replied, and the reply window (or the extra wait) has passed. */
export function needsAutoRefund(c: ConsultTimes, now: Date, policy: ConsultPolicy): boolean {
  const due = refundDeadline(c, policy.replyWindowMinutes);
  return c.status === "active" && c.firstReplyAt === null && due !== null && now >= due;
}

/**
 * "I'll wait longer for this vet": still no reply, the vet hasn't said they
 * can't, and the refund can still move later without passing the cap.
 * Returns the new refund time, or null when it can't be pushed.
 */
export function nextWait(
  c: SwitchState,
  now: Date,
  wait: { replyWindowMinutes: number; extraWaitMinutes: number; maxWaitMinutes: number },
): Date | null {
  if (c.status !== "active" || c.kind !== "full" || c.firstReplyAt || c.handoffAt || !c.openedAt) return null;
  const due = refundDeadline(c, wait.replyWindowMinutes);
  if (!due || due <= now) return null;
  const cap = c.openedAt.getTime() + wait.maxWaitMinutes * MINUTE;
  const next = Math.min(due.getTime() + wait.extraWaitMinutes * MINUTE, cap);
  return next > due.getTime() ? new Date(next) : null;
}

/** Active and its time is over (and it is not a refund case). */
export function needsClose(c: ConsultTimes, now: Date, policy: ConsultPolicy): boolean {
  return (
    c.status === "active" && c.closesAt !== null && c.closesAt <= now && !needsAutoRefund(c, now, policy)
  );
}

/** The chat is open for messages and calls; a vet who handed it off can't write in it any more. */
export function canSend(
  c: Pick<ConsultTimes, "status"> & { handoffAt?: Date | null },
  role: ConsultRole | "admin" = null,
): boolean {
  return c.status === "active" && !(role === "vet" && c.handoffAt);
}

/** Minutes left for the vet to reply before the automatic refund (null when not relevant). */
export function replyMinutesLeft(c: ConsultTimes, now: Date, policy: ConsultPolicy): number | null {
  if (c.status !== "active" || c.firstReplyAt || !c.openedAt) return null;
  const due = refundDeadline(c, policy.replyWindowMinutes);
  if (!due) return null;
  return Math.max(0, Math.ceil((due.getTime() - now.getTime()) / MINUTE));
}

export type ConsultRole = "owner" | "vet" | null;

export function roleIn(
  consult: { ownerId: string; providerProfileId: string },
  userId: string | null | undefined,
): ConsultRole {
  if (!userId) return null;
  if (consult.ownerId === userId) return "owner";
  if (consult.providerProfileId === userId) return "vet";
  return null;
}

export interface SwitchState extends ConsultTimes {
  kind: "full" | "quick";
  handoffAt: Date | null;
}

/**
 * The owner may move a paid chat to another vet, or take the money back now:
 * still no reply, and either the vet said they can't or `switchAfterMinutes`
 * have passed. Quick help has its own path.
 */
export function maySwitch(c: SwitchState, now: Date, switchAfterMinutes: number): boolean {
  if (c.status !== "active" || c.kind !== "full" || c.firstReplyAt || !c.openedAt) return false;
  return c.handoffAt !== null || now.getTime() - c.openedAt.getTime() >= switchAfterMinutes * MINUTE;
}

/** The vet may still say "can't take this now": no reply yet, not said already. */
export function mayHandOff(c: SwitchState): boolean {
  return c.status === "active" && c.kind === "full" && !c.firstReplyAt && !c.handoffAt;
}

/** A hand-off after this many minutes counts as late in the admin report (never a penalty). */
export function handoffLate(openedAt: Date, handoffAt: Date, graceMinutes: number): boolean {
  return handoffAt.getTime() - openedAt.getTime() > graceMinutes * MINUTE;
}

/**
 * Which reminder a chat still waiting for the vet's first reply is due:
 * 0 none yet, 1 after a third of the reply window, 2 after two thirds.
 */
export function nudgeStep(openedAt: Date, now: Date, replyWindowMinutes: number): 0 | 1 | 2 {
  const waited = (now.getTime() - openedAt.getTime()) / MINUTE;
  if (waited >= replyWindowMinutes) return 0;
  if (waited >= (replyWindowMinutes * 2) / 3) return 2;
  if (waited >= replyWindowMinutes / 3) return 1;
  return 0;
}
