/**
 * True when a Supabase session's sign-in methods (the JWT's `amr` claim: a list of
 * `{ method, timestamp }`, or plain strings in older tokens) include a password.
 */
export function usedPassword(amr: unknown): boolean {
  if (!Array.isArray(amr)) return false;
  return amr.some(
    (a: unknown) =>
      a === "password" || (typeof a === "object" && a !== null && "method" in a && a.method === "password"),
  );
}
