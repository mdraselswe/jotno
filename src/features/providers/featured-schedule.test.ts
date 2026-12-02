import { describe, expect, it } from "vitest";
import { nextFeaturedStart, withinBooking } from "./featured-schedule";

const now = new Date("2026-12-02T00:00:00Z");
const day = (n: number) => new Date(now.getTime() + n * 86_400_000);
const slot = (from: number, to: number) => ({ startsAt: day(from), endsAt: day(to) });

describe("nextFeaturedStart", () => {
  it("starts now while there is room", () => {
    expect(nextFeaturedStart([slot(-1, 5), slot(0, 3)], { now, days: 7, max: 3 })).toEqual(now);
  });

  it("a full district: the first day a place frees", () => {
    const full = [slot(-2, 5), slot(-1, 3), slot(0, 10)];
    expect(nextFeaturedStart(full, { now, days: 7, max: 3 })).toEqual(day(3));
  });

  it("skips a gap too short for the whole pack", () => {
    // A place frees on day 3, but a booked listing takes it again on day 4.
    const slots = [slot(-2, 5), slot(-1, 3), slot(0, 10), slot(4, 20)];
    expect(nextFeaturedStart(slots, { now, days: 7, max: 3 })).toEqual(day(5));
  });

  it("a second pack starts after the vet's own listing", () => {
    expect(nextFeaturedStart([slot(-1, 6)], { now, days: 7, max: 3, after: day(6) })).toEqual(day(6));
  });

  it("knows how far ahead it may sell", () => {
    expect(withinBooking(day(30), now, 60)).toBe(true);
    expect(withinBooking(day(61), now, 60)).toBe(false);
  });
});
