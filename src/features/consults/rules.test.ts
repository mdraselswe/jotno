import { describe, expect, it } from "vitest";
import {
  canSend,
  closesAt,
  handoffLate,
  mayHandOff,
  maySwitch,
  needsAutoRefund,
  needsClose,
  nextWait,
  nudgeStep,
  replyMinutesLeft,
  roleIn,
} from "./rules";

const policy = { openHours: 24, replyWindowMinutes: 30 };
const opened = new Date("2026-12-01T10:00:00Z");
const at = (min: number) => new Date(opened.getTime() + min * 60_000);
const active = {
  status: "active" as const,
  openedAt: opened,
  firstReplyAt: null,
  closesAt: closesAt(opened, policy),
};

describe("consult rules", () => {
  it("closes 24 hours after opening", () => {
    expect(closesAt(opened, policy).toISOString()).toBe("2026-12-02T10:00:00.000Z");
  });

  it("refunds when the vet is silent for the reply window", () => {
    expect(needsAutoRefund(active, at(29), policy)).toBe(false);
    expect(needsAutoRefund(active, at(30), policy)).toBe(true);
    expect(needsAutoRefund({ ...active, firstReplyAt: at(5) }, at(60), policy)).toBe(false);
    expect(needsAutoRefund({ ...active, status: "closed" }, at(60), policy)).toBe(false);
  });

  it("closes after its time, unless it is a refund case", () => {
    const replied = { ...active, firstReplyAt: at(3) };
    expect(needsClose(replied, at(24 * 60 - 1), policy)).toBe(false);
    expect(needsClose(replied, at(24 * 60), policy)).toBe(true);
    expect(needsClose(active, at(24 * 60), policy)).toBe(false); // never replied → refund instead
  });

  it("counts down the reply window", () => {
    expect(replyMinutesLeft(active, at(10), policy)).toBe(20);
    expect(replyMinutesLeft(active, at(45), policy)).toBe(0);
    expect(replyMinutesLeft({ ...active, firstReplyAt: at(1) }, at(10), policy)).toBeNull();
  });

  it("only active consults take messages", () => {
    expect(canSend(active)).toBe(true);
    expect(canSend({ status: "closed" })).toBe(false);
    expect(canSend({ status: "transferred" })).toBe(false);
  });

  it("a vet who handed the chat off can't write in it; the owner still can", () => {
    const handed = { status: "active" as const, handoffAt: at(5) };
    expect(canSend(handed, "vet")).toBe(false);
    expect(canSend(handed, "owner")).toBe(true);
    expect(canSend({ status: "active", handoffAt: null }, "vet")).toBe(true);
  });

  it("knows who is who", () => {
    const c = { ownerId: "u1", providerProfileId: "u2" };
    expect(roleIn(c, "u1")).toBe("owner");
    expect(roleIn(c, "u2")).toBe("vet");
    expect(roleIn(c, "u3")).toBeNull();
    expect(roleIn(c, undefined)).toBeNull();
  });
});

describe("switching vets", () => {
  const waiting = { ...active, kind: "full" as const, handoffAt: null };
  it("lets the owner switch after the wait, or at once when the vet hands off", () => {
    expect(maySwitch(waiting, at(14), 15)).toBe(false);
    expect(maySwitch(waiting, at(15), 15)).toBe(true);
    expect(maySwitch({ ...waiting, handoffAt: at(2) }, at(3), 15)).toBe(true);
  });
  it("never once the vet replied, for quick help, or after the chat ended", () => {
    expect(maySwitch({ ...waiting, firstReplyAt: at(1) }, at(20), 15)).toBe(false);
    expect(maySwitch({ ...waiting, kind: "quick" }, at(20), 15)).toBe(false);
    expect(maySwitch({ ...waiting, status: "refunded" }, at(20), 15)).toBe(false);
  });
  it("lets the vet hand off once, before replying", () => {
    expect(mayHandOff(waiting)).toBe(true);
    expect(mayHandOff({ ...waiting, handoffAt: at(1) })).toBe(false);
    expect(mayHandOff({ ...waiting, firstReplyAt: at(1) })).toBe(false);
  });
  it("marks a hand-off late only after the grace minutes", () => {
    expect(handoffLate(opened, at(10), 10)).toBe(false);
    expect(handoffLate(opened, at(11), 10)).toBe(true);
  });
});

describe("nudgeStep", () => {
  it("reminds the vet at a third and two thirds of the reply window", () => {
    expect(nudgeStep(opened, at(5), 30)).toBe(0);
    expect(nudgeStep(opened, at(10), 30)).toBe(1);
    expect(nudgeStep(opened, at(19), 30)).toBe(1);
    expect(nudgeStep(opened, at(20), 30)).toBe(2);
    expect(nudgeStep(opened, at(30), 30)).toBe(0);
  });
});

describe("waiting longer", () => {
  const wait = { replyWindowMinutes: 60, extraWaitMinutes: 60, maxWaitMinutes: 240 };
  const chat = { ...active, kind: "full" as const, handoffAt: null };

  it("pushes the refund an hour later each time, up to the cap", () => {
    const first = nextWait(chat, at(20), wait);
    expect(first?.toISOString()).toBe(at(120).toISOString());
    const third = nextWait({ ...chat, refundAfter: at(180) }, at(100), wait);
    expect(third?.toISOString()).toBe(at(240).toISOString());
    expect(nextWait({ ...chat, refundAfter: at(240) }, at(200), wait)).toBeNull();
  });

  it("not once the vet replied or said they can't, nor after the refund time", () => {
    expect(nextWait({ ...chat, firstReplyAt: at(5) }, at(20), wait)).toBeNull();
    expect(nextWait({ ...chat, handoffAt: at(5) }, at(20), wait)).toBeNull();
    expect(nextWait(chat, at(60), wait)).toBeNull();
  });

  it("the automatic refund waits for the owner's new time", () => {
    const p = { openHours: 24, replyWindowMinutes: 60 };
    const longer = { ...active, refundAfter: at(120) };
    expect(needsAutoRefund(longer, at(90), p)).toBe(false);
    expect(needsAutoRefund(longer, at(120), p)).toBe(true);
    expect(replyMinutesLeft(longer, at(90), p)).toBe(30);
  });
});
