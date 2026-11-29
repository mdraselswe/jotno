import { describe, expect, it } from "vitest";
import { paidRows, type LedgerRow } from "./ledger";
import { autoPick, orderChoices, refundPlan, transferMoney, transferRows } from "./transfer";

const at = new Date("2026-11-30T10:00:00Z");
const sum = (rows: LedgerRow[], kind: LedgerRow["kind"], providerId?: string) =>
  rows
    .filter((r) => r.kind === kind && (providerId === undefined || r.providerId === providerId))
    .reduce((n, r) => n + r.amount, 0);

/** The old chat's rows as applyPaid wrote them (cash, after points). */
const oldPaid = (fee: number, commission: number) =>
  paidRows({
    fee,
    commission,
    providerId: "A",
    paymentId: "p1",
    refId: "c1",
    availableAt: at,
    memo: "consult",
  });

describe("transferMoney", () => {
  it("asks only for the difference when the new vet costs more", () => {
    expect(transferMoney(40_000, 50_000)).toEqual({ due: 10_000, back: 0 });
  });
  it("gives the rest back when the new vet costs less", () => {
    expect(transferMoney(40_000, 30_000)).toEqual({ due: 0, back: 10_000 });
  });
  it("moves at once when the fee is the same", () => {
    expect(transferMoney(40_000, 40_000)).toEqual({ due: 0, back: 0 });
  });
  it("refuses broken amounts", () => {
    expect(() => transferMoney(-1, 100)).toThrow();
    expect(() => transferMoney(1.5, 100)).toThrow();
  });
});

describe("transferRows", () => {
  const cases = [
    { name: "higher fee", paid: 40_000, fee: 50_000, commission: 5_000 },
    { name: "lower fee", paid: 40_000, fee: 30_000, commission: 3_000 },
    { name: "same fee", paid: 40_000, fee: 40_000, commission: 4_000 },
  ];
  for (const c of cases) {
    it(`never pays twice (${c.name})`, () => {
      const before = oldPaid(c.paid, 4_000);
      const move = transferRows({
        from: { fee: c.paid, commission: 4_000, providerId: "A", paymentId: "p1", refId: "c1" },
        paid: c.paid,
        to: {
          fee: c.fee,
          commission: c.commission,
          providerId: "B",
          paymentId: "p1",
          refId: "c2",
          availableAt: at,
        },
        duePaymentId: c.fee > c.paid ? "p2" : null,
        memo: "moved",
      });
      const all = [...before, ...move];
      // The old vet ends with nothing, the new vet with their share of their own fee.
      expect(sum(all, "vet_payable", "A")).toBe(0);
      expect(sum(all, "commission", "A")).toBe(0);
      expect(sum(all, "vet_payable", "B")).toBe(c.fee - c.commission);
      expect(sum(all, "commission", "B")).toBe(c.commission);
      // Money kept = money in − money back = the new fee, all of it accounted for.
      expect(sum(all, "charge") - sum(all, "refund")).toBe(c.fee);
      expect(sum(all, "vet_payable") + sum(all, "commission")).toBe(c.fee);
      // The new vet's share waits for the new chat's end.
      expect(move.find((r) => r.kind === "vet_payable" && r.amount > 0)?.availableAt).toEqual(at);
    });
  }

  it("writes the charge when the money wasn't in the ledger yet (quick help)", () => {
    const rows = transferRows({
      from: null,
      paid: 9_900,
      to: { fee: 40_000, commission: 4_000, providerId: "B", paymentId: "q1", refId: "c2", availableAt: at },
      duePaymentId: "p2",
      memo: "quick help to chat",
    });
    expect(sum(rows, "charge")).toBe(40_000);
    expect(sum(rows, "refund")).toBe(0);
    expect(sum(rows, "vet_payable") + sum(rows, "commission")).toBe(40_000);
  });

  it("needs the difference's payment and matching old rows", () => {
    const to = {
      fee: 50_000,
      commission: 5_000,
      providerId: "B",
      paymentId: "p1",
      refId: "c2",
      availableAt: at,
    };
    expect(() =>
      transferRows({
        from: { fee: 40_000, commission: 4_000, providerId: "A", paymentId: "p1", refId: "c1" },
        paid: 40_000,
        to,
        duePaymentId: null,
        memo: "x",
      }),
    ).toThrow();
    expect(() =>
      transferRows({
        from: { fee: 35_000, commission: 4_000, providerId: "A", paymentId: "p1", refId: "c1" },
        paid: 40_000,
        to,
        duePaymentId: "p2",
        memo: "x",
      }),
    ).toThrow();
  });
});

describe("refundPlan", () => {
  it("takes from the biggest payment first and never more than it holds", () => {
    expect(
      refundPlan(
        [
          { id: "a", left: 9_900 },
          { id: "b", left: 30_100 },
        ],
        35_000,
      ),
    ).toEqual([
      { id: "b", amount: 30_100 },
      { id: "a", amount: 4_900 },
    ]);
  });
  it("refuses to give back more than is held", () => {
    expect(() => refundPlan([{ id: "a", left: 100 }], 200)).toThrow();
  });
  it("gives nothing for zero", () => {
    expect(refundPlan([{ id: "a", left: 100 }], 0)).toEqual([]);
  });
});

describe("orderChoices and autoPick", () => {
  const vets = [
    { id: "x", fee: 60_000, rating: 5 },
    { id: "y", fee: 30_000, rating: 4 },
    { id: "z", fee: 40_000, rating: 3 },
    { id: "w", fee: 20_000, rating: 4.5 },
  ];
  it("puts vets at or under what was paid first", () => {
    expect(orderChoices(vets, 40_000).map((v) => v.id)).toEqual(["w", "y", "z", "x"]);
  });
  it("puts the first vet's suggestions first within a group", () => {
    expect(orderChoices(vets, 40_000, ["z"]).map((v) => v.id)).toEqual(["z", "w", "y", "x"]);
  });
  it("auto-moves only to a vet that needs no extra payment", () => {
    expect(autoPick(vets, 40_000)?.id).toBe("w");
    expect(autoPick(vets, 10_000)).toBeNull();
  });
});
