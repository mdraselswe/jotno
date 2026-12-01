# Security baseline

What the starter does, and what each project adds.

## Built in

- **Headers** (`src/config/security.ts`): HSTS, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` (camera, mic and location for this site only — calls and "near me"; payment off), COOP. Sent in both render modes (ADR 0006).
- **Private pages** never enter the offline cache or the sitemap; robots.txt disallows them (ADR 0005). Call `clearOfflineCache()` on sign-out.
- **Secrets** only through `src/config/env.ts` (`serverEnv()`, zod-validated); `NEXT_PUBLIC_*` is public by definition.
- **Input**: validate everything that crosses a boundary (forms, Server Actions, route handlers, webhooks) with zod.

## Per project

- **Content-Security-Policy.** Built by `contentSecurityPolicy()` in `src/config/security.ts` and sent from next.config.ts (server mode). It starts report-only (`CSP_REPORT_ONLY`): watch the devtools console on real pages, add any origin that is really needed, then switch it to enforce. An allow-list, not nonces (nonces make every page dynamic). TURN/STUN and web-push services are not governed by CSP, so they are not listed.
- **Permissions-Policy.** Turn on what you use, e.g. `camera=(self), microphone=(self)` for video calls, `geolocation=(self)` for "near me".
- **Auth.** Short sessions, rate limits on sign-in and OTP, re-auth for sensitive actions. Authorise on the server for every request (and in the database with row-level security where available), never only in the UI.
- **Audit log** for sensitive data (health, money): who read or changed what, when.
- **Dependencies** stay current automatically (docs/updating.md).
