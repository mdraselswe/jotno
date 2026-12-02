import { z } from "zod";

/**
 * A vet's prescription for one consult, as plain data and rules. The vet can
 * write it while the chat is open and up to a day after it ends.
 */
export const RX_MAX_ITEMS = 15;
export const RX_EDIT_HOURS_AFTER_CLOSE = 24;

const line = (max: number) => z.string().trim().max(max);

export const rxItemSchema = z.object({
  name: line(120).min(2),
  dose: line(80).min(1),
  frequency: line(120).min(1),
  days: z.number().int().min(1).max(365).nullable(),
  note: line(200).optional(),
  productId: z.uuid().nullable().optional(),
});

export const rxSchema = z.object({
  diagnosis: line(1000).min(3),
  items: z.array(rxItemSchema).max(RX_MAX_ITEMS),
  advice: line(2000).optional(),
  followUpDays: z.number().int().min(1).max(180).nullable(),
});

export type RxInput = z.input<typeof rxSchema>;
export type Rx = z.output<typeof rxSchema>;
export type RxItemInput = z.input<typeof rxItemSchema>;

/** The vet's last prescription for the pet, offered in a follow-up to copy from. */
export interface RxPrevious {
  /** Already formatted for the reader ("25 Nov 2026"). */
  date: string;
  items: RxItemInput[];
}

/**
 * The form's rows with an earlier prescription's medicines added: blank rows
 * dropped, a medicine already in the list (same name) not added twice, at most
 * RX_MAX_ITEMS. Returns the new rows and how many were added.
 */
export function withPrevious(
  items: RxItemInput[],
  previous: readonly RxItemInput[],
): { items: RxItemInput[]; added: number } {
  const kept = withoutBlankRows(items);
  const key = (name: string) => name.trim().toLowerCase();
  const have = new Set(kept.map((i) => key(i.name)));
  const extra = previous
    .filter((i) => key(i.name) && !have.has(key(i.name)))
    .slice(0, Math.max(0, RX_MAX_ITEMS - kept.length))
    .map((i) => ({ ...i, note: i.note ?? "" }));
  const next = [...kept, ...extra];
  return { items: next.length > 0 ? next : [emptyRxItem()], added: extra.length };
}

/** A blank medicine row for the form. */
export const emptyRxItem = (): RxItemInput => ({
  name: "",
  dose: "",
  frequency: "",
  days: null,
  note: "",
  productId: null,
});

/**
 * Drops rows the vet left completely empty, so an untouched extra row doesn't
 * block saving; half-filled rows still fail validation.
 */
export function withoutBlankRows(items: RxItemInput[]): RxItemInput[] {
  return items.filter(
    (i) => [i.name, i.dose, i.frequency, i.note ?? ""].some((v) => v.trim() !== "") || i.days !== null,
  );
}

/** The vet may write or change the prescription now. */
export function canWriteRx(
  c: { status: string; closedAt: Date | null; firstReplyAt: Date | null },
  now: Date,
): boolean {
  if (c.status === "active") return true;
  if (c.status !== "closed" || !c.closedAt || !c.firstReplyAt) return false;
  return now.getTime() - c.closedAt.getTime() <= RX_EDIT_HOURS_AFTER_CLOSE * 3_600_000;
}

/** The date to check again, from the prescription date and follow-up days (UTC day string). */
export function followUpDay(writtenAt: Date, days: number | null): string | null {
  if (!days) return null;
  return new Date(writtenAt.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

export type RxItemField = "name" | "dose" | "frequency";
export interface RxErrors {
  diagnosis: boolean;
  /** By row index in the form (blank rows are never wrong). */
  items: Record<number, RxItemField[]>;
}

/** Which fields stop the form from saving, for marking them in place. */
export function rxErrors(input: Pick<RxInput, "diagnosis" | "items">): RxErrors | null {
  const diagnosis = !rxSchema.shape.diagnosis.safeParse(input.diagnosis).success;
  const items: Record<number, RxItemField[]> = {};
  input.items.forEach((item, i) => {
    if (withoutBlankRows([item]).length === 0) return;
    const bad = (["name", "dose", "frequency"] as const).filter(
      (f) => !rxItemSchema.shape[f].safeParse(item[f]).success,
    );
    if (bad.length > 0) items[i] = bad;
  });
  return diagnosis || Object.keys(items).length > 0 ? { diagnosis, items } : null;
}
