/**
 * Featured listings: at most `max` vets on top of a district at once. When the
 * district is full, a vet can still buy: their listing starts on the first day
 * a place stays free for the whole pack (and after their own listing ends, so
 * a second pack extends the first). Pure: the dashboard shows the date, and
 * payment uses it again (so two vets paying together never make it four).
 */
export interface Booked {
  startsAt: Date;
  endsAt: Date;
}

const DAY = 86_400_000;

/** How many listings are live at `t`. */
const liveAt = (slots: readonly Booked[], t: number) =>
  slots.filter((s) => s.startsAt.getTime() <= t && t < s.endsAt.getTime()).length;

export function nextFeaturedStart(
  slots: readonly Booked[],
  { now, days, max, after = null }: { now: Date; days: number; max: number; after?: Date | null },
): Date {
  const earliest = Math.max(now.getTime(), after?.getTime() ?? 0);
  const candidates = [earliest, ...slots.map((s) => s.endsAt.getTime()).filter((e) => e > earliest)].sort(
    (a, b) => a - b,
  );
  for (const c of candidates) {
    const end = c + days * DAY;
    // The count only goes up where another listing starts, so check there and at the start.
    const points = [c, ...slots.map((s) => s.startsAt.getTime()).filter((p) => p > c && p < end)];
    if (points.every((p) => liveAt(slots, p) < max)) return new Date(c);
  }
  // Unreachable: after the last listing ends nothing is live.
  return new Date(Math.max(earliest, ...slots.map((s) => s.endsAt.getTime())));
}

/** Whether a start is close enough to sell now (no pre-booking months ahead). */
export const withinBooking = (start: Date, now: Date, maxDaysAhead: number) =>
  start.getTime() - now.getTime() <= maxDaysAhead * DAY;
