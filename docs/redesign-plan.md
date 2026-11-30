# Jotno v2 redesign: the A+C system, phase by phase

Branch `redesign/jotno-v2` (from `redesign/pro-ui`). The approved prototype (Home, Vets, Chat on mobile and desktop) is `reports/jotno-hifi/prototype/index.html` in the main checkout. Decision record: [ADR 0017](adr/0017-a-plus-c-design-system.md).

**A (Clarity, after Apple Health):** a cool grouped background, white inset grouped lists, coloured icon tiles, big rounded display titles, a floating pill tab bar, blue pill buttons.
**C (Companion, after Bevel):** "যত্ন", a glossy yellow companion who speaks in a bubble, soft pastel glows, small alive moments (a blink, a hop, eyes that follow the pointer).

## Ground rules (every phase)

- **Real features only.** No AI chat, food log, weight history, subscription or search that the code doesn't have.
- **Config first.** Colours go in `site.ts` and `globals.css` tokens, the look in `design.ts`, fonts in `fonts.ts`, and text in `i18n/messages` (bn and en). Components use tokens only.
- **The landing hero stays as it is.** It keeps its warm paper, its fonts and its orbit, through the `theme-paper` scope. Only its buttons follow the new system. Every other landing section moves to A+C.
- **SEO is never touched.** We don't change metadata, JSON-LD, canonical/alternates, sitemap, robots, one `h1` per page, heading order, link text or server-rendered copy. Animation never hides content in the server HTML, and the LCP element is never animated at load.
- **Performance.** Lighthouse (local method, median of 3) on `/`, `/vets`, `/shop` and `/vet/[slug]` before and after. No score may go down. Motion is CSS first, `<ViewTransition>` second, `motion/react` only in client leaves, and GSAP only on the landing page (as today).
- **Every screen:** 360px, 768px (tablet), 1280px; light and dark; keyboard; screen reader; reduced motion (complete and static); loading skeleton twins; empty and error states.
- Commit per phase (Conventional Commits). `pnpm check` must pass before each commit.

## Common patterns → shared components

These come first, so most pages change through them:

| Pattern (prototype)                                                                                        | Component                                                                  | Where                                |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------ |
| Large display title + one line of help                                                                     | `PageHeader` (restyled: Baloo display, larger, the icon tile is an A tile) | `components/layout/app-ui.tsx`       |
| Inset grouped list: rows of at least 62px, hairline inset 60px, 34px icon tile, trailing value/tag/chevron | `GroupedList`, `GroupedRow`                                                | `components/layout/grouped-list.tsx` |
| Coloured icon tile (blue, orange, green, amber, red, violet, grey)                                         | `IconTile`                                                                 | same                                 |
| Status pill (amber "soon", green "ok", red "today")                                                        | `StatusBadge` (A pill tones)                                               | `app-ui.tsx`                         |
| Number tile                                                                                                | `StatCard` (white, soft, icon tile)                                        | `app-ui.tsx`                         |
| Card with a title row                                                                                      | `SectionCard` (borderless white, grouped header)                           | `app-ui.tsx`                         |
| Sliding segmented control (links or buttons)                                                               | `Segmented` (thumb slides with the snap curve)                             | `components/layout/segmented.tsx`    |
| Filter chip row                                                                                            | `FilterPills` (A chips, never clipped)                                     | `app-ui.tsx`                         |
| Health mini ring                                                                                           | `HealthRing`                                                               | `components/layout/health-ring.tsx`  |
| Companion "যত্ন" + speech bubble + glows                                                                    | `Companion`, `CompanionCard`                                               | `components/brand/companion.tsx`     |
| Empty state with the companion                                                                             | `EmptyState` (companion option)                                            | `app-ui.tsx`                         |
| Floating pill tab bar, sliding indicator                                                                   | `TabBar`                                                                   | `components/layout/tab-bar.tsx`      |
| Desktop sidebar 236px, sliding highlight                                                                   | `SectionLayout` / `SideNav`                                                | `components/layout/section-nav.tsx`  |
| Header (glass pill)                                                                                        | `SiteHeader` (A colours, blue pill CTA)                                    | `components/layout/site-header.tsx`  |
| Bottom sheet (scrim, sheet curve)                                                                          | `Sheet` (`side="bottom"` restyle)                                          | `components/ui/sheet.tsx`            |
| Primary pill button 46 / 54                                                                                | `Button` (pill shape, primary blue, snap press)                            | design knobs                         |
| Toasts (top on phones, bottom on desktop)                                                                  | sonner config                                                              | `features.toaster`                   |
| Entrance stagger (55ms, rise 14px)                                                                         | `rv` utility (CSS, `--i`)                                                  | `globals.css`                        |
| Message pop, typing dots, send wake                                                                        | chat CSS utilities                                                         | `globals.css`                        |

## Phases

### Phase 1: Foundation

- Tokens (light and dark): page `#F3F3F8` / `#0E0E12`, surfaces white / `#1A1A20`, ink `#15151A`, blue `#3550D6`, status and soft tints from the prototype. Every pair is AA.
- `design.ts`: pill controls, soft elevation, a cool neutral (hue 286), radius 0.75rem.
- `fonts.ts`: Baloo Da 2 as the display face (`--font-display`, headings). The UI stays on DM Sans + Noto Sans Bengali.
- Motion tokens: `ease-snap`, `ease-smooth`, `ease-play`, `ease-sheet`; `rv` stagger; ambient companion keyframes (all off under reduced motion).
- The `theme-paper` scope pins the hero's old look.
- ADR 0017, docs (design-system, motion).

### Phase 2: Shell and kit

- Header, floating tab bar, mobile menu (theme + language segmented, as today), sidebar, chip nav.
- `app-ui` restyle, plus `GroupedList`, `IconTile`, `Segmented`, `HealthRing`, `Companion`.
- Everything is previewed on `/dev`.

### Phase 3: Owner (account)

- `/account`: a companion hero (greeting + the next due health item, in a bubble), a health card (rings per pet from `dueState`), "কী করতে চান?" quick tiles (2×2 + emergency), and a right rail on desktop (next appointment, recent chats, invite).
- Pets: list (grouped rows with avatar and next due), detail (header, health timeline as a grouped list), forms (grouped sections, sticky save).
- Appointments, consults, orders, invite, adoption (mine), settings: language **and** theme segmented controls, grouped rows.

### Phase 4: Vets and booking

- `/vets` (+ `for/[species]`, `in/[district]`): segmented filter, a quick ৳99 card, "এখন অনলাইন" / "পরে আসবেন" grouped sections, an online pulse. The desktop list has a sticky side summary. SEO copy and links stay.
- `/vet/[slug]`: profile header (avatar, verified, rating), grouped facts, fees, a sticky book bar on phones. Book and consult forms follow the grouped form pattern.
- `/quick`, `/emergency`.

### Phase 5: Chat

- `/chat/[id]`: A bubbles (blue own, white other), the message pop, typing dots, send wake, the prescription card flash. Desktop gets an info panel (pet card, key/value, prescription, follow-up, end chat).
- `/chat/[id]/prescription`: a clean printable sheet.

### Phase 6: E-commerce (deep)

- **Listing `/shop`:** a category rail with icon tiles (by species band); a "for your pet" row (species from the owner's pets, when signed in); product tiles (photo on a soft band, price, discount pill, stock, quick add → stepper with the snap press); sort as a segmented control; filters in a bottom sheet on phones and a sticky sidebar on desktop.
- **Product `/shop/[slug]`:** a gallery with a shared-element morph from the tile; price block (save pill); grouped rows for delivery, COD and return; qty stepper; a sticky add bar on phones; related products.
- **Cart and checkout `/shop/cart`:** grouped item rows with swipe-free steppers and undo; a free-delivery progress ring; contact, address and payment as grouped sections; the coupon field; a sticky total (phones) and a sticky summary (desktop); the step indicator.
- **Orders `/account/orders`, `/account/orders/[id]`:** status pills and a timeline (grouped list with icons), cancel in a sheet.
- **Pay `/pay/[id]`:** keeps the merchant layout in the new skin.
- **Admin shop:** products, categories, coupons, orders, reports through the shared table and grouped forms.

### Phase 7: Public and content

- **Landing (not the hero):** steps as icon-tile cards, live vets with the companion bubble, pricing on grouped cards, shop teaser, FAQ as a grouped disclosure list, the emergency card, community, adoption, the for-vets band.
- Questions (list, detail, ask), articles (list, detail: reading layout), adopt (list, detail), about, for-vets, join, legal pages, login, onboarding, 404 and error (with the companion).

### Phase 8: Vet dashboard

- Overview (companion greeting + today's queue as grouped rows + stat tiles), consults, quick, appointments, schedule, earnings, articles, questions, profile, featured, promote.

### Phase 9: Admin

- Overview stats, users, vets (+ detail), consults (+ detail), payments, payouts, reports, referrals, featured, articles, BVC, audit, settings, all through `PageHeader` + `DataTable` + `SectionCard`.

### Phase 10: QA and hand-over

- Light/dark sweep at 360 / 768 / 1280 on every route group (screenshots in `reports/redesign-v2/`).
- `pnpm check`, e2e + axe, and Lighthouse before/after (`reports/redesign-v2/lighthouse.md`).
- Docs updated; push the branch.
