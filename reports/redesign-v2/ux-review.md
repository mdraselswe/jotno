# UX review: every page, every role

2026-12-01, branch `redesign/jotno-v2`.

**The bar:** the owner's `/account` section. On desktop it has three columns:

- a section nav;
- a main column of grouped lists with small captions and "see all" links;
- a right rail of "next up" cards.

It has one blue action per screen, icon tiles, status badges, and empty states that say what to do next.

**What changed:** every page in the four areas (public + shop, owner, vet + chat, admin) was reviewed against that bar, and the gaps were fixed. UI and layout only:

- no backend, route, metadata, `h1`, canonical or JSON-LD changes;
- the landing hero is untouched.

## The patterns applied everywhere

1. **Main column + rail on desktop.** Pages that were one narrow column floating in a wide screen now use the `/account` layout:
   - a main column, plus a sticky 18.75–20rem rail at `xl`;
   - forms are two columns where they read better.
   - On phones the rail stacks in a sensible order, with destructive actions last.
2. **One blue action per screen.** Where two primaries competed, the second became `soft`. Examples: vet profile, product page, pet detail, order detail, prescription, questions, adopt, articles.
3. **Grouped lists instead of piles of stat tiles.** "What needs me now" comes first, with count badges and "see all". Figures move to an "at a glance" rail.
4. **No dead ends.** Empty states use `EmptyState` / grouped rows with a next step, and detail pages get a back link or a breadcrumb.
5. **Touch and phones.** Shop add-to-cart is a 40px target (was 34px), back pills are 40px, and sticky save bars sit above the tab bar (`--tabbar-space`). The chat page no longer scrolls an empty strip under the composer.
6. **Accessibility.**
   - The chat page now has an `h1`.
   - The login brand panel no longer puts an `h2` before the `h1`.
   - Every role change in admin asks for confirmation.
7. **Skeletons follow the new shapes,** so nothing jumps when content arrives.

## Public pages and shop

| Page                                         | What changed                                                                                                                                                                                                                                                   | Why                                                                                         |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `/vets`, `/vets/for/*`, `/vets/in/*`         | The hero now lines up with the filters and results: the full-width container with readable-width children. Species and district pages get a visible breadcrumb ("Find a vet › Cat"). The empty state's second button is soft. A sort icon was added on phones. | At 1280px the hero sat about 8rem right of the list below it. Detail pages had no way back. |
| `/vet/[slug]`                                | The hero's Chat buttons now show on tablets only. Phones use the bottom bar and desktops the sticky price card.                                                                                                                                                | Desktop showed two blue "Chat" buttons at once.                                             |
| `/shop`                                      | The card's add, stepper and "out of stock" buttons use the full control height, and the skeleton matches. A sort icon was added on phones.                                                                                                                     | A 34px target was the card's only action.                                                   |
| `/shop/[slug]`                               | "Add to cart" is soft; "Buy now" stays the one blue action, in the buy box and the phone sticky bar.                                                                                                                                                           | One primary.                                                                                |
| `/shop/cart`                                 | The signed-out "Sign in" card button is soft.                                                                                                                                                                                                                  | The summary's "Sign in to order" is the primary.                                            |
| `/questions`, `/questions/[id]`              | The side "Ask" is soft. The back pill is unified (h-10, focus ring, press). The outline rings on answers and photos were removed.                                                                                                                              | One primary; the A+C rule of no borders.                                                    |
| `/articles/[slug]`                           | The back pill is unified. Share moved into the byline row. The author card's "Profile" is soft.                                                                                                                                                                | Share took a row of its own; there were two primaries.                                      |
| `/adopt`, `/adopt/[id]`                      | The side "Post" is soft. The fact tiles are white cards like the vet profile stats. Photos use the card shadow.                                                                                                                                                | One primary; consistent cards.                                                              |
| `/emergency`                                 | The hero lines up with the body.                                                                                                                                                                                                                               | The hero was centred narrower than the content below.                                       |
| `/about`                                     | The values cards use the kit `IconTile`.                                                                                                                                                                                                                       | Hand-built tiles didn't match the rest.                                                     |
| `/quick`, `/questions/ask`, `/vet/*/consult` | Desktop is two columns: a sticky intro and how-it-works on the left, the form on the right. Phones are unchanged.                                                                                                                                              | A long single form column on a wide screen.                                                 |
| `/vet/[slug]/book`                           | No free slots shows an `EmptyState` with a "chat instead" action. The header splits vet info and fees on desktop.                                                                                                                                              | A bare dashed box was a dead end; the fees stretched to 1200px.                             |
| `/login`                                     | The brand panel title is a `p` (same look).                                                                                                                                                                                                                    | An `h2` came before the `h1`.                                                               |

## Owner (`/account`)

| Page                         | What changed                                                                                                                                                                                            | Why                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `/account`                   | Pet tiles align to the top.                                                                                                                                                                             | A pet with no status pill sat lower.      |
| `/account/settings`          | Home layout. The main column has Profile, then Sign out and Danger zone side by side. The rail has Language, Theme and Notifications. On phones the destructive actions come last.                      | One narrow 768px column on desktop.       |
| `/account/orders`            | Order cards are 2 columns from `xl`. "Browse shop" is the header's blue action.                                                                                                                         | Use the width.                            |
| `/account/orders/[id]`       | A back link at the top. The main column has pay, tracking and items. The sticky rail has deliver-to, payment, cancel/print and a support call link (44px). The duplicate bottom action row was removed. | Actions always in view, and one way back. |
| `/account/consults`          | The list sits beside a "start a new chat" rail: find a vet, ask free, quick consult.                                                                                                                    | A lone list with no next step.            |
| `/account/appointments`      | Lists are 2 columns from `xl`. "No upcoming visits" is a grouped row linking to vets.                                                                                                                   | A plain sentence was a dead end.          |
| `/account/pets`              | The empty state is `EmptyState` with the companion and "Add pet".                                                                                                                                       | A bare dashed box.                        |
| `/account/pets/[id]`         | The rail's "Ask a vet" is soft.                                                                                                                                                                         | "Add a record" is the page's primary.     |
| `/account/pets/new`, `/edit` | The form is the main column with a sticky photo rail. Photo stays first on phones.                                                                                                                      | A thin 672px form column on desktop.      |
| `/account/adoption`          | Posts are 2 columns from `xl`.                                                                                                                                                                          | Use the width.                            |
| `/account/quick/[id]`        | Status sits in the main column, with a "how it works" rail.                                                                                                                                             | A 576px column on desktop.                |

## Vet (`/dashboard`) and chat

| Page                        | What changed                                                                                                                                                                                                                                                                                                                                                             | Why                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `/dashboard`                | Rebuilt on the `/account` layout. The greeting has one blue action, "Reply to {name}" (or "Edit profile" when unverified). Then come "Chats waiting for your reply" as a grouped list with "New" badges, today's visits, and 2×2 quick-action tiles. The rail has "At a glance" (waiting, today, this month's earnings, rating), push notifications and "Get featured".  | There was no primary action, four equal stat cards, and quick-action text was cut off. |
| `/dashboard/consults`       | The inbox is grouped by urgency: waiting for reply (red count), open (green), earlier. The rail has follow-ups due and "more owners to help" (quick pool, open questions).                                                                                                                                                                                               | One long undifferentiated list.                                                        |
| `/dashboard/appointments`   | The rail shows the weekly clinic hours with "Edit". A missing-hours banner keeps the one blue button.                                                                                                                                                                                                                                                                    | Hours were hidden behind a button; there were two primaries.                           |
| `/dashboard/questions`      | "Answer" on every card is soft.                                                                                                                                                                                                                                                                                                                                          | A blue button on every card.                                                           |
| `/dashboard/articles`       | With no guides, the header "New guide" is soft.                                                                                                                                                                                                                                                                                                                          | The empty state's button is the primary.                                               |
| `/chat/[id]`                | On desktop the page widens, with a 20rem case panel: the other person, the problem details (pet, summary, notes, follow-up, earlier visits) and the prescription. The conversation keeps its readable width. The case strip under the header is for phones and tablets only. The name in the header is the `h1`. The page no longer scrolls past the composer on phones. | Desktop was a 768px column. The page had no `h1`. Phones scrolled an empty strip.      |
| `/chat/[id]/prescription`   | Print is soft when "Buy all" is there. Toolbar buttons are one height. The back pill is 40px.                                                                                                                                                                                                                                                                            | Two primaries; uneven buttons.                                                         |
| `/dashboard/promote/poster` | The back pill is 40px.                                                                                                                                                                                                                                                                                                                                                   | Touch target.                                                                          |

## Admin (`/admin`)

| Page                                            | What changed                                                                                                                                                                                                                                                                          | Why                                                                          |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `/admin`                                        | Rebuilt on the `/account` layout. "Needs attention" is a grouped list with red or amber tiles, a count per row, a link to the filtered list and an "N waiting" badge. Then come the consults and people numbers. The rail has money (links to payouts and payments) and common tasks. | Four stacked groups of tiles had equal weight, and nothing urgent stood out. |
| `/admin/settings`                               | Two columns on `xl`: bKash and Nagad side by side, then COD and delivery. The sticky save bar sits above the phone tab bar.                                                                                                                                                           | A single 768px column; the save bar covered the tab bar.                     |
| `/admin/bvc`                                    | The main column has search, results and the add form. The rail has stats, sources and how-to. Search comes first on phones.                                                                                                                                                           | Half-empty rows.                                                             |
| `/admin/reports`                                | A red "N open" badge sits in the header.                                                                                                                                                                                                                                              | A count at a glance.                                                         |
| `/admin/payments`, `/payouts`, `/consults/[id]` | The stat grids match their tile count (3 or 5 across).                                                                                                                                                                                                                                | Empty slots or an orphan tile.                                               |
| `/admin/payouts`, `/referrals`                  | The tables sit under a section heading instead of a card inside a card. The empty payouts list is an `EmptyState`. The watch list has an amber heading with a count.                                                                                                                  | Card-in-card, and a double list on phones.                                   |
| `/admin/shop`, `/shop/products`                 | The shared `AdminSearch` (clear button, icon submit on phones), with search before the filters.                                                                                                                                                                                       | Hand-made search forms that differed from every other list.                  |
| `/admin/shop/orders/[id]`, `/products/[id]`     | The shared `BackLink`. "Call customer" is soft.                                                                                                                                                                                                                                       | Consistency; two primaries.                                                  |
| `/admin/users`                                  | Every role change asks for confirmation. Only "make admin" used to.                                                                                                                                                                                                                   | A vet demoted to owner by one misclick is hard to undo.                      |

Already at the bar (read, unchanged):

- Owner: invite, adoption new/edit, onboarding, pay.
- Vet: schedule, earnings, profile, quick, article form.
- Admin: appointments, articles, audit, consults, featured, users list, vets, categories, coupons, shop reports.

## Fixed after the visual check

All 69 captures of the production build (phone, tablet, desktop, light and dark) were checked by two reviewers. These were fixed:

- **`/vets`, `/vets/for/*`, `/vets/in/*`**: an empty band (about 125px) showed when the species/district link lists came back empty. `SectionBand hideEmpty` now drops a band with no heading.
- **`/vet/[slug]` on tablets**: the hero Chat and the price card's Chat were both blue on the first screen. The hero row was removed; the price cards carry the same links.
- **`/shop/[slug]` phone buy bar**: the price lost its ৳ under the buttons. "Add" is icon-only there (it keeps its label for screen readers).
- **`/account`**: the pet row cut off the "add pet" tile on desktop. It wraps from `lg` up.
- **`/account/orders/[id]`**: the bKash mark stretched into a full-width bar, and the tracking step without a date sat lower than the rest.
- **`/admin`**: the number tiles were four across in the narrow main column, so labels wrapped to four lines. They are 2×2 beside the rail and four across on wide screens.
- **`/admin/payments`**: payer names were cut to "Dr. …" on phones. Names keep at least 12rem and the row wraps. Any `StatGrid` with an odd last tile on phones now spans the row.
- **`/admin/users`, `/admin/shop`**: names and items were clipped while the badge columns stayed half empty. Those columns get minimum widths, and the role select fits "পোষা প্রাণীর মালিক".
- **`/dashboard/consults`**: in the follow-ups rail, names broke over three lines. The due date now wraps below the name.
- **Footer in dark mode**: the "জরুরি" button turned coral with white text (2.9:1) on the yellow footer. The sun surface keeps the light red.

Left as nits:

- the sticky day pill covering the top message while scrolling (normal for a sticky separator);
- admin settings inputs about 12px apart where one label wraps to two lines;
- the narrower centred container on `/quick`, `/questions/ask` and `/emergency`.

## Round 2: the owner's notes

| Note                                                           | Fix                                                                                                                                                                                                              |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vet profile: name and details didn't read as their own section | The profile header is a full-width soft-blue band, like the listing pages' heroes. The rating, consults and years sit in one white card beside the name on desktop and under it on phones. The skeleton matches. |
| Vet home: the notification card was cramped in the rail        | `PushPrompt` is laid out by its own width (container query). In a narrow rail the text takes the full width and the buttons sit under it; on a wide card it is one row. Every page that shows it benefits.       |
| Admin home: tile labels ran into their icons on wide screens   | Beside the rail the number tiles stay two across. `StatCard` puts the icon above the label whenever the tile itself is narrow (under 11rem), on every page.                                                      |
| Admin search boxes were hard to see                            | `AdminSearch` (consults, vets, users, audit, BVC, shop, products) is white with the card shadow, like the public search bars. The default field fill was nearly the page colour.                                 |
| Admin clinic visits: columns overlapped                        | The date and time are on two lines. Vet, owner and reason get minimum widths, and the fee pair keeps its own width.                                                                                              |

## Round 3: found in the wide-screen check

- **Admin clinic visits at 1280px:** seven columns were 970px in an 820px box, so the Cancel buttons sat out of view. The Cancel button is now under the status badge; the table fits.
- **Admin shop orders at 1280px:** the table was 1056px and hid its last columns. The date is under the order number and the payment method under the total.
- **Admin home money rail:** labels like "আয় হওয়া টাকা (৩০ দিন)" were cut off. `GroupedRow` has a `wrap` option, used in the admin rail.
- **Admin payouts:** the method now starts at the vet's saved payout account, so a bank-paid vet isn't recorded as bKash.
- **Chat:** production's emoji picker and voice messages are merged; the composer field and voice bar use the redesign's flat field.

## Security fixes made with this round

From the security review (the full list is in the final report):

- **Demo accounts can't sign in outside the demo site.** `getViewer` refuses `is_demo` profiles unless `NEXT_PUBLIC_DEMO` is on. The seeded demo admin shares a public password. If the demo seed ever reached the production database, anyone could have signed in as admin through Supabase directly.
- **The quick-help pool is for verified vets only.** A self-declared vet, which is a draft profile, could read every open paid question and its private photos. `openPool` now returns nothing unless the provider is verified.
- **Client issue reports are rate-limited by the trusted IP** (`ipFromHeaders`). They used the first `X-Forwarded-For` entry, which the browser can set.

## Found, not fixed (needs data or a product decision)

- **Shop**
  - No ratings on products.
  - No "notify me when back in stock".
  - No "popular picks" in an empty cart (the cart lives in the browser, so it would mean a new DB read on every cart view).
- **Admin**
  - List headers can't show totals: the list queries fetch one page plus one.
- **Owner home**
  - "Active chats" once said none while `/account/consults` showed an open chat. It showed correctly in the final check; watch for it.
- **Vet home**
  - The "available now" switch shows off while the duty hours say available. The state is correct but reads as a contradiction.
- **Demo data**
  - An open question advertises puppies with a phone number. It needs moderation.
- **iOS**
  - The keyboard can cover the chat composer: iOS Safari ignores `interactive-widget`. A small `visualViewport` offset would fix it. Untested; there's no iOS device here.

## Verification

Run on 1 December 2026 against a production build (server mode, the demo site's data) after merging production's emoji and voice work.

- **Types and unit tests:** `tsc` passes; Vitest 73 files and 438 tests pass with no errors.
- **e2e (Playwright, desktop and mobile):** 88 passed, 7 skipped. Of 8 failures:
  - 3 desktop flows timed out on a cold server; all 9 desktop flows passed on a re-run.
  - 4 smoke tests (robots, sitemap) fail because the build used the demo site's env, whose robots.txt blocks everything and has no sitemap on purpose.
  - The emoji test needs the local Supabase stack with its mail catcher for sign-in codes, which wasn't running.
- **Width check:** every admin, vet and owner list page was measured at 1280px. No page scrolls sideways, and every table fits its box. Clinic visits and shop orders didn't fit before round 3.
- **Screenshots:** the vet profile (1536, 1880, phone, dark), the vet home with the notification card (1536, phone), the admin home, consult search, clinic visits, shop orders and payouts, and the chat composer with emoji and voice (phone, light and dark, owner and vet).
- **Lighthouse:** interleaved A/B against production (9b91476), median of 5 runs.

  | Page                     | Form factor | Perf (production → this) | Accessibility | Best practices | SEO     |
  | ------------------------ | ----------- | ------------------------ | ------------- | -------------- | ------- |
  | `/`                      | Mobile      | 46 → 48                  | 100 → 100     | 96 → 100       | 66 → 69 |
  | `/vet/dr-arifur-rahman/` | Mobile      | 55 → 54                  | 100 → 100     | 96 → 100       | 63 → 66 |
  | `/vet/dr-arifur-rahman/` | Desktop     | 94 → 95                  | 100 → 100     | 96 → 100       | 63 → 66 |
  - The mobile vet profile runs overlap: 52–58 for production, 50–59 for this build. It matches the earlier A/B (57 → 57).
  - Desktop `/` swings 66–85 on both sides on this machine.
  - One run without `lang` coincided with a demo database connection reset, which sends Next's bare error document; the other runs scored 100.
