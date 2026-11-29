import { describe, expect, it } from "vitest";
import {
  convertFrom,
  formatClock,
  inDutyWindow,
  isUnanswered,
  mayConvert,
  minutesLeft,
  onDuty,
  ownerCanSend,
  parseClock,
  quickCommission,
  upgradeFee,
} from "./rules";

const now = new Date("2026-11-25T12:00:00Z");

describe("inDutyWindow", () => {
  it("handles a daytime window", () => {
    expect(inDutyWindow(600, 540, 1020)).toBe(true); // 10:00 in 09:00–17:00
    expect(inDutyWindow(1020, 540, 1020)).toBe(false);
  });
  it("handles a window past midnight", () => {
    expect(inDutyWindow(1380, 1080, 120)).toBe(true); // 23:00 in 18:00–02:00
    expect(inDutyWindow(60, 1080, 120)).toBe(true);
    expect(inDutyWindow(600, 1080, 120)).toBe(false);
  });
  it("treats equal start and end as all day, missing as never", () => {
    expect(inDutyWindow(5, 0, 0)).toBe(true);
    expect(inDutyWindow(5, null, 60)).toBe(false);
  });
});

describe("onDuty", () => {
  const off = { availableNow: false, availableUntil: null, dutyStart: null, dutyEnd: null };
  it("is on duty while available now", () => {
    expect(onDuty({ ...off, availableNow: true }, now, 0)).toBe(true);
    expect(
      onDuty({ ...off, availableNow: true, availableUntil: new Date("2026-11-25T11:00:00Z") }, now, 0),
    ).toBe(false);
  });
  it("is on duty inside duty hours", () => {
    expect(onDuty({ ...off, dutyStart: 540, dutyEnd: 1020 }, now, 600)).toBe(true);
    expect(onDuty(off, now, 600)).toBe(false);
  });
});

describe("money", () => {
  it("splits ৳99 into ৳70 for the vet and ৳29 for Jotno", () => {
    expect(quickCommission(9_900, 7_000)).toBe(2_900);
  });
  it("charges the difference to upgrade, at least ৳1", () => {
    expect(upgradeFee(50_000, 9_900)).toBe(40_100);
    expect(upgradeFee(9_900, 9_900)).toBe(100);
  });
});

describe("waiting", () => {
  const openedAt = new Date("2026-11-25T11:30:00Z");
  it("counts down the answer window", () => {
    expect(minutesLeft({ status: "open", openedAt }, now, 60)).toBe(30);
    expect(minutesLeft({ status: "claimed", openedAt }, now, 60)).toBeNull();
  });
  it("is unanswered once the window is over", () => {
    expect(isUnanswered({ status: "open", openedAt }, now, 30)).toBe(true);
    expect(isUnanswered({ status: "open", openedAt }, now, 60)).toBe(false);
  });
});

describe("ownerCanSend", () => {
  it("limits follow-ups only in quick chats", () => {
    expect(ownerCanSend("quick", 5, 6)).toBe(true);
    expect(ownerCanSend("quick", 6, 6)).toBe(false);
    expect(ownerCanSend("full", 100, 6)).toBe(true);
  });
});

describe("clock", () => {
  it("parses and formats HH:MM", () => {
    expect(parseClock("18:30")).toBe(1110);
    expect(parseClock("24:00")).toBeNull();
    expect(parseClock("")).toBeNull();
    expect(formatClock(1110)).toBe("18:30");
  });
});

describe("toward a full chat", () => {
  const opened = new Date("2026-11-29T10:00:00Z");
  const at = (min: number) => new Date(opened.getTime() + min * 60_000);
  it("an open question only after the wait", () => {
    const r = { status: "open" as const, openedAt: opened };
    expect(mayConvert(r, at(19), 20)).toBe(false);
    expect(mayConvert(r, at(20), 20)).toBe(true);
    expect(convertFrom(r, 20)).toEqual(at(20));
  });
  it("a credit at once; never once answered, used, refunded or unpaid", () => {
    expect(mayConvert({ status: "credited", openedAt: opened }, at(0), 20)).toBe(true);
    for (const status of ["claimed", "used", "refunded", "cancelled", "pending_payment"] as const)
      expect(mayConvert({ status, openedAt: opened }, at(90), 20)).toBe(false);
    expect(mayConvert({ status: "open", openedAt: null }, at(90), 20)).toBe(false);
  });
});
