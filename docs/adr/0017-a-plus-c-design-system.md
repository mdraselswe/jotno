# 0017. The A+C design system and the companion "যত্ন"

Date: 2026-11-30 · Status: accepted

## Context

The owner picked a direction from three researched samples: **A, Clarity** (after Apple Health: grouped lists, icon tiles, big rounded titles) and **C, Companion** (after Bevel: a glossy character who talks to you). An animated prototype of Home, Vets and Chat on mobile and desktop was approved as is, and every page of every role is to follow it. The landing hero was liked as it is and must not change its look.

## Decision

- **Colour.** The page is cool grey `#F3F3F8` in light mode and `#0E0E12` in dark mode. Surfaces are white and `#1A1A20`. Ink is `#15151A`. Blue `#3550D6` is the one action colour. Status colours have soft tints: green "ঠিক আছে", amber "শিগগির", red "আজ". The values live in `site.ts` (brand and page) and `globals.css` (the rest). Every text pair meets AA.
- **Shape and depth.** Pill controls, soft shadows, no borders (hairline separators inside lists only), radius 0.75rem (cards 19px, sheets 24px). Set through the existing knobs in `design.ts`.
- **Type.** Baloo Da 2 is the display face for headings only (`--font-display`; it covers Bangla and Latin). The UI stays on DM Sans + Noto Sans Bengali, so body text and its performance don't change. The Baloo files aren't preloaded and use `display: swap` with metric fallbacks. Only the 700 weight ships (65 KB, not the 120 KB variable file), and on a first visit it loads after the page: `--font-display` points at the face (`--font-display-face`) only once `<html>` has `.display-font`, which ThemeScript adds 1.5 s after `load`, or before first paint when an earlier visit already cached it. Measured A/B against the old look, the variable file had cost about 0.5 s of mobile LCP.
- **Motion.** Four named curves (`snap` for presses and tabs, `smooth` for panels, `play` for the companion, `sheet` for bottom sheets) and a 55ms entrance stagger. Everything is transform or opacity, and all of it is off under reduced motion. App screens stay in CSS, View Transitions and small `motion/react` leaves. GSAP stays on the landing page only.
- **The companion "যত্ন".** A drawn CSS/SVG character (a yellow blob, glowing eyes, a blue plus): no image files, no canvas, and decorative (`aria-hidden`). What it "says" is real text in the page (a bubble next to it), so screen readers and search engines read the words, not the character. It floats, breathes and blinks. Its eyes follow a fine pointer, set through two CSS variables in one small client leaf. It's used on the owner home, empty states, 404/error and a few landing sections. It never appears in dense tables or forms.
- **Marketing sections are full-width colour bands.** Below the hero, and on the other public pages, each section is a band whose colour runs edge to edge, like the header and the footer (`SectionBand` in `components/layout/section-band.tsx`). Neighbouring bands alternate: white, the grey canvas, and a few soft tints (blue for vets, amber for pricing, green for adoption). In dark mode the tints are used at half strength over the card colour. On a white band, inner cards turn into canvas-coloured wells with no shadow. One or two call-outs per page (emergency, joining as a vet) sit on a rounded `SectionCallout` instead, which runs edge to edge on phones so no width is lost to double gutters. Bands were chosen over rounded panels for every section because panels left too little width on phones. This is a CSS-only change: headings, copy, links and structured data are unchanged.
- **The hero keeps its old look** through a `theme-paper` scope that pins the warm paper background, the old neutrals and the old heading face inside the hero only.

## Consequences

- Most pages change through the shared kit (`app-ui`, `grouped-list`, `segmented`, `section-nav`, `tab-bar`, `site-header`). New screens must use it instead of their own cards.
- One more font family to watch in Lighthouse. If it ever costs a score, headings fall back to the UI face by changing `--font-display` alone.
- `/dev` previews every new piece; `docs/design-system.md` and `docs/motion.md` describe them.
