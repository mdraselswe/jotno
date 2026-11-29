import { describe, expect, it } from "vitest";
import { inDutyHours, isOnline } from "./online";

const now = new Date("2026-11-29T08:00:00Z");
const off = { availableNow: false, availableUntil: null, dutyStart: null, dutyEnd: null, busyUntil: null };
const later = new Date(now.getTime() + 3_600_000);
const earlier = new Date(now.getTime() - 60_000);

describe("isOnline", () => {
  it("is online with the switch on, until it expires", () => {
    expect(isOnline({ ...off, availableNow: true, availableUntil: later }, now, 600)).toBe(true);
    expect(isOnline({ ...off, availableNow: true, availableUntil: earlier }, now, 600)).toBe(false);
  });
  it("is online inside duty hours without the switch", () => {
    expect(isOnline({ ...off, dutyStart: 780, dutyEnd: 1020 }, now, 800)).toBe(true);
    expect(isOnline({ ...off, dutyStart: 780, dutyEnd: 1020 }, now, 1020)).toBe(false);
  });
  it("is never online while busy", () => {
    expect(isOnline({ ...off, availableNow: true, busyUntil: later }, now, 600)).toBe(false);
    expect(isOnline({ ...off, dutyStart: 0, dutyEnd: 0, busyUntil: later }, now, 600)).toBe(false);
    expect(isOnline({ ...off, availableNow: true, busyUntil: earlier }, now, 600)).toBe(true);
  });
});

describe("inDutyHours", () => {
  it("runs past midnight when the end is before the start", () => {
    expect(inDutyHours(1380, 1320, 120)).toBe(true);
    expect(inDutyHours(60, 1320, 120)).toBe(true);
    expect(inDutyHours(600, 1320, 120)).toBe(false);
  });
  it("is all day when start equals end, and off when unset", () => {
    expect(inDutyHours(5, 0, 0)).toBe(true);
    expect(inDutyHours(5, null, 60)).toBe(false);
  });
});
