/**
 * Whether a vet shows as online, as a plain function (the SQL twin is
 * `onlineSql` in server/online.ts). Duty hours are minutes from midnight in
 * Dhaka; an end before the start runs past midnight, equal means all day.
 */
export interface OnlineInput {
  availableNow: boolean;
  availableUntil: Date | null;
  dutyStart: number | null;
  dutyEnd: number | null;
  busyUntil: Date | null;
}

export function inDutyHours(minute: number, start: number | null, end: number | null): boolean {
  if (start === null || end === null) return false;
  if (start === end) return true;
  return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}

export function isBusy(v: Pick<OnlineInput, "busyUntil">, now: Date): boolean {
  return v.busyUntil !== null && v.busyUntil > now;
}

/** The switch is on (and not expired) or it is duty time, and the vet isn't busy. */
export function isOnline(v: OnlineInput, now: Date, dhakaMinute: number): boolean {
  if (isBusy(v, now)) return false;
  const switchOn = v.availableNow && (v.availableUntil === null || v.availableUntil > now);
  return switchOn || inDutyHours(dhakaMinute, v.dutyStart, v.dutyEnd);
}
