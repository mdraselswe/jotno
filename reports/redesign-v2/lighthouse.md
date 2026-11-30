# Lighthouse: redesign (A+C) vs the old look

Measured on 2026-11-30 against local production builds of the same data (demo env).

- **base**: `9b91476`, the last commit before the redesign, served on :3101
- **v2**: `9cd8e24` (`redesign/jotno-v2`), served on :3100

## Method

- Lighthouse 13.6.0, `--headless=new --no-first-run --disable-site-isolation-trials`, with " Chrome-Lighthouse" appended to the UA (as PSI does).
- **Interleaved A/B**: each run measures base and v2 back to back, alternating which goes first, so machine drift hits both sides equally.
- 5 runs per page per form factor; the tables show medians, and the last column lists every performance run.
- Single-build runs on this machine swing by ±5 points. A leftover headless browser was also burning CPU during the first rounds, so only these interleaved runs count.

## Mobile (median of 5)

| Page                     | Perf    | A11y      | Best pr.  | SEO     | LCP           | TBT            | CLS           | Perf runs (base / v2)           |
| ------------------------ | ------- | --------- | --------- | ------- | ------------- | -------------- | ------------- | ------------------------------- |
| `/`                      | 45 → 47 | 100 → 100 | 100 → 100 | 69 → 69 | 5.58 → 5.63 s | 2319 → 2144 ms | 0.004 → 0.004 | 42 45 51 45 49 / 47 43 51 47 47 |
| `/vets/`                 | 51 → 50 | 100 → 100 | 100 → 100 | 69 → 69 | 5.32 → 5.51 s | 1740 → 2219 ms | 0.004 → 0.007 | 51 51 50 52 51 / 51 50 52 49 50 |
| `/shop/`                 | 52 → 51 | 100 → 100 | 100 → 100 | 66 → 66 | 5.18 → 5.33 s | 1777 → 1923 ms | 0.004 → 0.004 | 52 52 53 51 52 / 53 51 51 52 51 |
| `/shop/cat-carrier-bag/` | 53 → 51 | 100 → 100 | 100 → 100 | 66 → 66 | 5.04 → 5.21 s | 1329 → 1410 ms | 0.002 → 0.007 | 50 53 53 56 59 / 37 51 56 62 50 |
| `/vet/dr-arifur-rahman/` | 57 → 57 | 100 → 100 | 100 → 100 | 66 → 66 | 5.02 → 5.20 s | 968 → 1096 ms  | 0.002 → 0.002 | 55 59 56 57 59 / 54 59 53 57 58 |

## Desktop (median of 5)

| Page                     | Perf    | A11y      | Best pr.  | SEO     | LCP           | TBT          | CLS           | Perf runs (base / v2)           |
| ------------------------ | ------- | --------- | --------- | ------- | ------------- | ------------ | ------------- | ------------------------------- |
| `/`                      | 72 → 82 | 100 → 100 | 100 → 100 | 69 → 69 | 1.20 → 1.41 s | 443 → 270 ms | 0.001 → 0.001 | 62 76 72 69 91 / 82 61 87 65 83 |
| `/vets/`                 | 93 → 93 | 100 → 100 | 100 → 100 | 69 → 69 | 1.08 → 1.10 s | 182 → 166 ms | 0.001 → 0.002 | 97 97 93 88 87 / 97 93 97 92 93 |
| `/shop/`                 | 96 → 96 | 100 → 100 | 100 → 100 | 66 → 66 | 1.01 → 1.08 s | 123 → 90 ms  | 0.001 → 0.002 | 94 96 98 98 94 / 94 95 96 98 98 |
| `/shop/cat-carrier-bag/` | 95 → 96 | 100 → 100 | 100 → 100 | 66 → 66 | 1.01 → 1.04 s | 93 → 69 ms   | 0.001 → 0.002 | 95 94 98 95 98 / 95 98 95 96 97 |
| `/vet/dr-arifur-rahman/` | 96 → 96 | 100 → 100 | 100 → 100 | 66 → 66 | 0.98 → 1.05 s | 92 → 67 ms   | 0.001 → 0.004 | 92 96 97 95 96 / 95 98 96 98 94 |

SEO is 66/69 on both sides because the demo site is `noindex` on purpose (`is-crawlable`); it is not a code issue. Titles, canonicals, one `h1` per page and JSON-LD are unchanged.

## What the measurements changed

1. **Display font.** The variable Baloo Da 2 files (120 KB) sat before LCP and cost about 0.5 s of mobile LCP.
   - Now only the 700 weight ships (65 KB).
   - On a first visit it loads 1.5 s after `load`; repeat visits get it from the cache before first paint (`fonts.ts`, `theme-script.tsx`, ADR 0017).
   - The switch restyles only the headings. A switch at `:root` had cost a 180 ms style + layout task.
2. **Discount badges.** White on the red tile measured 3.91:1, which failed contrast. They now use the soft-red pair, and accessibility is 100 on every page.
3. **Hero heading face.** The landing hero's `h1` had picked up Baloo. It is back on its approved DM Sans / Noto face.

## Still open

- Mobile performance medians are within 1–2 points of the old look on four pages: inside the run-to-run spread, but not above it. `/` is +2 and the vet profile is level.
- The remaining gap is about 18 KB more JS on every page. Turbopack's chunk merging gives the root layout its own copy of modules that global-error already ships: the `cn` tables, the site config and the formatter.
  - `experimental.turbopackChunking.minChunkSize: 35000` removes the copy. Gzip JS dropped to about +6 KB over the old look, for 2 more requests.
  - It was tested and not kept. In a 3-way desktop A/B (old look / default / 35000, median of 5), the product and vet pages were level: 87/83/85 and 90/90/91. The landing page's TBT went up, though: 386 / 455 / 565 ms, perf 74 / 71 / 68.
  - Fewer bytes did not buy a better score, so the default stays.

### Section bands (full-width colour bands on public pages)

- CSS only. The same measurement put the landing on desktop at 71 against 74 for the old look. The runs overlap (66–77 against 69–76), so this is re-measured with more runs after the next round of changes.
- Mobile was level on every page (`/` 46 → 45, `/vets/` 50 → 51, `/shop/` 52 → 50, product 46 → 45, vet 53 → 51, `/about/` 55 → 57); every pair is within its run spread.
- Best practices showed 96 on servers run from a bare worktree: `manifest.webmanifest` and `/icons/*` are generated into `public/` at build time and were missing there. A full build serves them, and it scores 100.

## Screenshots

`<page>-<phone|tablet|desktop>-<light|dark>.webp` in this folder are full-page captures of the v2 production build with reduced motion and the display font already cached. Phone is 390×844 @2x, tablet 768×1024, desktop 1280×900. On phone captures, the floating tab bar shows mid-page because of how full-page capture works.

## e2e (smoke + flows, axe included)

86 passed on the v2 build; the paid-chat flow timed out once on a cold demo database and then passed 3/3. Four checks fail by design under the demo env, whose build writes a noindex `robots.txt` and no `sitemap.xml` (`scripts/generate-assets.ts`, unchanged): the sitemap and private-paths checks, on desktop and mobile. Specs that need the local Supabase stack were not run, because this server pointed at the demo backend.
