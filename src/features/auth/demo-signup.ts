/**
 * The demo site opens no new accounts: only the seeded demo people and accounts that already
 * existed may sign in. Google creates the account during the sign-in itself, so the callback
 * asks whether this sign-in just made it (and then undoes it).
 */
export const DEMO_NEW_ACCOUNT_WINDOW_MS = 2 * 60_000;

/** True when the account was created within the last two minutes (or its date is unreadable). */
export function justCreated(createdAt: string | null | undefined, now = Date.now()): boolean {
  if (!createdAt) return true;
  const at = Date.parse(createdAt);
  if (Number.isNaN(at)) return true;
  return now - at < DEMO_NEW_ACCOUNT_WINDOW_MS;
}

/** Supabase's answer when an email code is asked for an address with no account and sign-ups are off. */
export function isSignupRefused(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "otp_disabled" || /signups? not allowed/i.test(error.message ?? "");
}
