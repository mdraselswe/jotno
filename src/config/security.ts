/**
 * HTTP security headers for every response. Server mode sends them from
 * next.config.ts; static mode writes them into the host config (`pnpm mode`):
 * public/_headers (Cloudflare, Netlify) or vercel.json.
 *
 * Content-Security-Policy is separate (`contentSecurityPolicy` below): it
 * depends on the Supabase project and Sentry DSN, so next.config.ts builds it.
 */
export const SECURITY_HEADERS: { key: string; value: string }[] = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

/**
 * Sent only by our own server (server mode). The host's CDN (Hostinger's
 * hcdn) offers HTTP/3, and Chrome on some networks here gets stuck on it:
 * JavaScript chunks hang for ~45 s and then fail with ERR_QUIC_PROTOCOL_ERROR,
 * so links stop responding and navigations end on the error page. Over
 * HTTP/2 the same files arrive in well under a second. `clear` tells the
 * browser to forget the HTTP/3 offer and stay on HTTP/2.
 */
export const SERVER_HEADERS: { key: string; value: string }[] = [{ key: "Alt-Svc", value: "clear" }];

/**
 * CSP rollout: true sends Content-Security-Policy-Report-Only, so browsers
 * log what the policy would block (devtools console) without blocking it.
 * Switch to false (enforce) once a few weeks of real use show no violations.
 */
export const CSP_REPORT_ONLY = true;

/** Profile pictures of people who signed in with Google. */
const AVATAR_ORIGINS = ["https://*.googleusercontent.com"];

/** Payment pages a form or a redirect after one may go to (SSLCommerz, live and sandbox). */
const PAYMENT_ORIGINS = ["https://securepay.sslcommerz.com", "https://sandbox.sslcommerz.com"];

export interface CspInput {
  /** NEXT_PUBLIC_SUPABASE_URL: auth, REST, storage (images, voice, uploads). */
  supabaseUrl: string;
  /** NEXT_PUBLIC_SENTRY_DSN, when set: the browser reports errors to its host. */
  sentryDsn?: string | undefined;
  /** `next dev` needs eval for React's debugging tools. */
  dev?: boolean;
}

const originOf = (url: string | undefined): string | null => {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
};

/**
 * The page's Content-Security-Policy. An allow-list, not nonces: nonces make
 * every page dynamic, and the theme/PWA scripts and Next's own payload are
 * inline, so scripts keep 'unsafe-inline' and the policy limits where code
 * and data may come from.
 *
 * Origins and why:
 * - Supabase (https + wss): sign-in, Realtime chat and calls signalling,
 *   storage images, voice messages and direct uploads.
 * - Google profile pictures (googleusercontent.com) for Google sign-ins.
 * - Sentry, when a DSN is set.
 * - SSLCommerz: the checkout form-action.
 *
 * Not in the policy because CSP does not govern them:
 * - TURN/STUN (Cloudflare `turn.cloudflare.com`, or TURN_URLS such as
 *   Metered): WebRTC ICE traffic is outside CSP; the browser gets the ICE
 *   list from our own /api, and our server calls rtc.live.cloudflare.com.
 * - Web push (fcm.googleapis.com, web.push.apple.com, *.notify.windows.com,
 *   updates.push.services.mozilla.com): the browser's push service talks to
 *   them, and our server sends to them; page scripts never fetch them.
 */
export function contentSecurityPolicy({ supabaseUrl, sentryDsn, dev = false }: CspInput): string {
  const supabase = originOf(supabaseUrl);
  const realtime = supabase?.replace(/^http/, "ws") ?? null;
  const sentry = originOf(sentryDsn);
  const list = (...items: (string | null | false)[]) => items.filter(Boolean).join(" ");
  const directives: [string, string][] = [
    ["default-src", "'self'"],
    ["script-src", list("'self'", "'unsafe-inline'", dev && "'unsafe-eval'")],
    ["style-src", "'self' 'unsafe-inline'"],
    ["img-src", list("'self'", "data:", "blob:", supabase, ...AVATAR_ORIGINS)],
    ["media-src", list("'self'", "blob:", supabase)],
    ["font-src", "'self' data:"],
    ["connect-src", list("'self'", supabase, realtime, sentry)],
    ["worker-src", "'self' blob:"],
    ["manifest-src", "'self'"],
    ["frame-src", "'self'"],
    ["frame-ancestors", "'none'"],
    ["object-src", "'none'"],
    ["base-uri", "'self'"],
    ["form-action", list("'self'", ...PAYMENT_ORIGINS)],
  ];
  return directives.map(([name, value]) => `${name} ${value}`).join("; ");
}

/** The CSP header (report-only while CSP_REPORT_ONLY is true). */
export function cspHeader(input: CspInput): { key: string; value: string } {
  return {
    key: CSP_REPORT_ONLY ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy",
    value: contentSecurityPolicy(input),
  };
}
