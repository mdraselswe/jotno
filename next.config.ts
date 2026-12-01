import type { NextConfig } from "next";
import { buildCpus, isIndexable, isProduction, site } from "./src/config/index.ts";
import { DEFAULT_LOCALE, PREFIXED_LOCALES } from "./src/config/locale.ts";
import { publicEnv } from "./src/config/env.ts";
import { cspHeader, SECURITY_HEADERS, SERVER_HEADERS } from "./src/config/security.ts";

/**
 * One codebase, two build modes (src/config/site.ts → `render`, or RENDER_MODE):
 *
 * - static: `output: "export"` writes plain HTML to out/. Cache Components and
 *   Partial Prefetching are off because Next can't use them in export mode.
 *   Server-only features (Server Actions, cookies, request-time route handlers)
 *   fail the build, so you find out early. Security headers come from the host
 *   config that `pnpm mode` writes.
 * - server: full Next.js with Cache Components ("use cache", cacheLife, cacheTag)
 *   and Partial Prefetching, the current Next defaults.
 *
 * Languages: pages live in app/[locale]. The default locale is served without a
 * prefix: server mode rewrites `/about/` → `/bn/about/` in src/proxy.ts (static
 * `pnpm dev` with the rewrites below) and redirects `/bn/about/` → `/about/`; a static build copies the
 * default locale's export to the root instead (scripts/postbuild.ts).
 * See docs/adr/0004-i18n-routing.md.
 */
const isStatic = site.render === "static";

/** Not another locale's prefix: `/en`, `/en/…` stay as they are. */
const notPrefixed = PREFIXED_LOCALES.length > 0 ? `(?!(?:${PREFIXED_LOCALES.join("|")})(?:/|$))` : "";

const localeRouting: Pick<NextConfig, "redirects" | "rewrites"> = {
  async redirects() {
    return [
      { source: `/${DEFAULT_LOCALE}`, destination: "/", permanent: true },
      { source: `/${DEFAULT_LOCALE}/:path*`, destination: "/:path*", permanent: true },
    ];
  },
  async rewrites() {
    // afterFiles: public files, _next and route handlers outside [locale] win first.
    return {
      beforeFiles: [],
      afterFiles: [
        { source: "/", destination: `/${DEFAULT_LOCALE}` },
        { source: `/:path(${notPrefixed}.*)`, destination: `/${DEFAULT_LOCALE}/:path` },
      ],
      fallback: [],
    };
  },
};

// `next dev` of a static project runs without `output: "export"` and with the locale
// rewrites (export-mode dev can not rewrite to [locale]; postbuild only runs after a build).
// Static-only limits are still enforced by `next build`, which `pnpm check` and CI run.
// `next dev` sets NODE_ENV=development before it loads this file.
const dev = !isProduction;

/**
 * BUILD_CPUS (shared hosting such as Hostinger): the whole account may run only
 * ~115 processes + threads, so starting a process fails (EAGAIN) and Turbopack
 * hung at "Creating an optimized production build". Use threads, not processes:
 * loaders in worker threads ("force": Node 24 warns about a teardown crash that
 * only hits watch-mode addons like fsevents), page data and prerendering in
 * worker threads, that many of them, and leave the type check to CI (it ran out
 * of memory there). scripts/build.ts trims each Node's own thread pools.
 */
const smallBuildMachine: Pick<NextConfig, "typescript"> & { experimental: NextConfig["experimental"] } =
  buildCpus === undefined
    ? { experimental: {} }
    : {
        experimental: {
          cpus: buildCpus,
          workerThreads: true,
          turbopackPluginRuntimeStrategy: "forceWorkerThreads",
        },
        typescript: { ignoreBuildErrors: true },
      };

// A plain object, not a `(phase) => config` function: some hosts (Hostinger)
// merge their own settings into the exported object and skip a function.
const config: NextConfig = {
  reactCompiler: true,
  typedRoutes: true,
  trailingSlash: true,
  poweredByHeader: false,
  // app/global-not-found.tsx: the 404 for URLs outside app/[locale] (out/404.html in static mode).
  experimental: { globalNotFound: true, ...smallBuildMachine.experimental },
  ...(smallBuildMachine.typescript && { typescript: smallBuildMachine.typescript }),
  ...(isStatic
    ? dev
      ? { images: { unoptimized: true }, ...localeRouting }
      : { output: "export", images: { unoptimized: true } }
    : {
        cacheComponents: true,
        partialPrefetching: true,
        async headers() {
          // The demo site: noindex on every response (pages, files, API), whatever a page says.
          const noindex = isIndexable ? [] : [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }];
          const csp = cspHeader({
            supabaseUrl: publicEnv.NEXT_PUBLIC_SUPABASE_URL,
            sentryDsn: publicEnv.NEXT_PUBLIC_SENTRY_DSN,
            dev,
          });
          return [{ source: "/:path*", headers: [...SECURITY_HEADERS, csp, ...SERVER_HEADERS, ...noindex] }];
        },
        // The unprefixed → default-locale rewrite lives in src/proxy.ts here: a
        // next.config rewrite drops the query from the router payload's
        // rewrite header, so client navigations between ?filter= URLs on
        // default-locale pages showed the first page's results.
        // `/bn/…` → `/…` is a redirect in src/proxy.ts too (a config redirect loops on Netlify).
      }),
  // Tailwind v4 through its Turbopack loader (set up by create-next-app).
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default config;
