import { describe, expect, it } from "vitest";
import { canFollowUp, followUpBlock, type FollowUpParent } from "./follow-up";

const parent: FollowUpParent = {
  ownerId: "owner",
  providerId: "vet",
  patientId: "pet",
  status: "closed",
  firstReplyAt: new Date("2026-11-20T10:00:00Z"),
};
const same = { ownerId: "owner", providerId: "vet", patientId: "pet" };

describe("followUpBlock", () => {
  it("allows the same owner, vet and pet after a chat the vet answered", () => {
    expect(followUpBlock(parent, same)).toBeNull();
    expect(canFollowUp(parent, "owner")).toBe(true);
  });

  it("blocks someone else's chat", () => {
    expect(followUpBlock(parent, { ...same, ownerId: "other" })).toBe("notOwner");
    expect(canFollowUp(parent, "other")).toBe(false);
  });

  it("needs the chat to have ended, not refunded or still open", () => {
    for (const status of ["active", "refunded", "cancelled", "pending_payment"] as const)
      expect(followUpBlock({ ...parent, status }, same)).toBe("notClosed");
  });

  it("needs the vet to have answered", () => {
    expect(followUpBlock({ ...parent, firstReplyAt: null }, same)).toBe("noReply");
  });

  it("stays with the same vet and pet", () => {
    expect(followUpBlock(parent, { ...same, providerId: "vet2" })).toBe("otherVet");
    expect(followUpBlock(parent, { ...same, patientId: "pet2" })).toBe("otherPet");
    expect(followUpBlock(parent, { ...same, patientId: null })).toBe("otherPet");
  });

  it("lets any pet through when the first chat's pet was removed", () => {
    expect(followUpBlock({ ...parent, patientId: null }, { ...same, patientId: "pet2" })).toBeNull();
  });
});
