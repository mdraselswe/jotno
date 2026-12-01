/**
 * Options for the Supabase session cookies (merged over @supabase/ssr's
 * defaults: path "/", SameSite=Lax).
 *
 * Secure on the live https site, so the session never travels over plain
 * http. Left off for local http (dev, e2e on http://localhost), where some
 * browsers drop Secure cookies.
 *
 * Not HttpOnly: the browser client (sign-in, Realtime chat) reads the session
 * from document.cookie, so these cookies have to stay readable by JavaScript.
 */
export function sessionCookieOptions(production: boolean, siteUrl: string): { secure: boolean } {
  return { secure: production && siteUrl.startsWith("https://") };
}
