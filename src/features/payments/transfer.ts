/**
 * Moving a paid chat to another vet, as plain functions (no database), so the
 * money is unit-tested. Amounts are integer poisha.
 *
 * The owner already paid `paid` (cash, after points). The new vet's full fee
 * applies: points go back to the owner's balance, a follow-up's lower price
 * and a coupon are dropped. So:
 *   new fee higher → the owner pays only the difference (`due`)
 *   new fee lower  → the rest goes back to the owner (`back`)
 *   the same       → nothing to pay, nothing back
 */
import type { LedgerRow } from "./ledger";

export interface TransferMoney {
  /** What the owner still has to pay. */
  due: number;
  /** What goes back to the owner. */
  back: number;
}

export function transferMoney(paid: number, newFee: number): TransferMoney {
  whole(paid);
  whole(newFee);
  return { due: Math.max(0, newFee - paid), back: Math.max(0, paid - newFee) };
}

export interface LedgerSide {
  /** What this chat's ledger rows were written with (cash: after points). */
  fee: number;
  commission: number;
  providerId: string;
  paymentId: string;
  refId: string;
}

/**
 * The ledger rows of a move, written together with the move (one
 * transaction): the old vet's share and Jotno's commission are taken back,
 * the new vet's are written, and only the difference moves as money.
 *
 * `from` null: the money was not in the ledger yet (an unanswered quick-help
 * question becoming a full chat), so its charge is written here.
 */
export function transferRows(input: {
  from: LedgerSide | null;
  /** Cash the owner already paid. */
  paid: number;
  to: LedgerSide & { availableAt: Date };
  /** The payment of the difference (when there is one). */
  duePaymentId: string | null;
  memo: string;
}): LedgerRow[] {
  const { from, to, paid, memo } = input;
  whole(paid);
  whole(to.fee);
  whole(to.commission);
  if (to.commission > to.fee) throw new Error("commission is more than the fee");
  if (from && from.fee !== paid) throw new Error("the old chat's rows don't match what was paid");
  const { due, back } = transferMoney(paid, to.fee);
  if (due > 0 && !input.duePaymentId) throw new Error("a difference needs its payment");
  const rows: LedgerRow[] = [];
  const row = (r: Omit<LedgerRow, "memo" | "availableAt"> & { availableAt?: Date | null }): LedgerRow => ({
    availableAt: null,
    memo,
    ...r,
  });
  if (from) {
    rows.push(
      row({
        kind: "commission",
        amount: -from.commission,
        providerId: from.providerId,
        paymentId: from.paymentId,
        refId: from.refId,
      }),
      row({
        kind: "vet_payable",
        amount: -(from.fee - from.commission),
        providerId: from.providerId,
        paymentId: from.paymentId,
        refId: from.refId,
      }),
    );
  } else if (paid > 0) {
    rows.push(
      row({
        kind: "charge",
        amount: paid,
        providerId: to.providerId,
        paymentId: to.paymentId,
        refId: to.refId,
      }),
    );
  }
  if (due > 0 && input.duePaymentId)
    rows.push(
      row({
        kind: "charge",
        amount: due,
        providerId: to.providerId,
        paymentId: input.duePaymentId,
        refId: to.refId,
      }),
    );
  if (back > 0)
    rows.push(
      row({
        kind: "refund",
        amount: back,
        providerId: to.providerId,
        paymentId: to.paymentId,
        refId: to.refId,
      }),
    );
  rows.push(
    row({
      kind: "commission",
      amount: to.commission,
      providerId: to.providerId,
      paymentId: to.paymentId,
      refId: to.refId,
    }),
    row({
      kind: "vet_payable",
      amount: to.fee - to.commission,
      providerId: to.providerId,
      paymentId: to.paymentId,
      refId: to.refId,
      availableAt: to.availableAt,
    }),
  );
  return rows;
}

/**
 * How much of each payment to give back, largest first, so a refund never
 * returns more than a payment still holds. `left` is what each still holds.
 */
export function refundPlan(
  payments: { id: string; left: number }[],
  amount: number,
): { id: string; amount: number }[] {
  whole(amount);
  const out: { id: string; amount: number }[] = [];
  let rest = amount;
  for (const p of [...payments].sort((a, b) => b.left - a.left)) {
    if (rest <= 0) break;
    const take = Math.min(rest, Math.max(0, p.left));
    if (take > 0) out.push({ id: p.id, amount: take });
    rest -= take;
  }
  if (rest > 0) throw new Error("not enough money held to give back");
  return out;
}

/**
 * Vets the owner can move to, cheapest-to-switch first: those at or under
 * what was paid (nothing more to pay, and no wait for a manual payment check),
 * the vets the first vet suggested first within each group.
 */
export function orderChoices<T extends { id: string; fee: number; rating: number | null }>(
  vets: T[],
  paid: number,
  suggested: readonly string[] = [],
): T[] {
  const rank = (v: T) => (v.fee <= paid ? 0 : 1);
  const hint = (v: T) => (suggested.includes(v.id) ? 0 : 1);
  return [...vets].sort(
    (a, b) => rank(a) - rank(b) || hint(a) - hint(b) || (b.rating ?? 0) - (a.rating ?? 0) || a.fee - b.fee,
  );
}

/** The vet an emergency auto-move picks: no extra payment ever, best rated, the suggested first. */
export function autoPick<T extends { id: string; fee: number; rating: number | null }>(
  vets: T[],
  paid: number,
  suggested: readonly string[] = [],
): T | null {
  return (
    orderChoices(
      vets.filter((v) => v.fee <= paid),
      paid,
      suggested,
    )[0] ?? null
  );
}

function whole(value: number) {
  if (!Number.isInteger(value) || value < 0)
    throw new Error(`Amount must be whole, non-negative poisha: ${value}`);
}
