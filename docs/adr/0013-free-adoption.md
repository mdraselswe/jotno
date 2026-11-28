# 0013. Free adoption posts: a notice board, never a market

Date: 2026-11-29 · Status: accepted

## Context

Owners who can't keep a pet ask on Facebook groups, where pets are often sold, numbers are scraped and nobody checks who takes the animal. Jotno already has owners, pets, districts, uploads, reports and notifications, so a small adoption board costs almost nothing to run. The risks are legal and moral: selling animals, protected wildlife, unsafe meetings, and people blaming Jotno when a hand-over goes wrong.

## Decision

**A notice board, not a service.** Jotno shows posts and passes on a phone number. It doesn't check owners, adopters or animals, takes part in no hand-over and takes no responsibility for what happens between them. This is said on every adoption page in a highlighted box (`AdoptionRulesBanner`), in both pledges, in the owner and adopter checklists (`SafetyChecklist`), on `/legal/adoption`, and in the terms. The owner is told plainly that checking the adopter is their duty alone (`adopt.safe.ownerDuty`).

**Always free.** There is no price field. Money words (টাকা, দাম, বিকাশ, tk, price, sell…) and phone numbers in the description are refused on the client and again on the server (`findForbidden` in `features/adoption/rules.ts`). Reports with the reason "asking for money" let people flag the rest.

**Cats, dogs and rabbits only** (`ADOPTION_SPECIES_SLUGS`). Birds and wild animals are left out because of the Wildlife (Conservation and Security) Act 2012; farm animals are a trade, not adoption.

**Pledges are stored.** Posting needs the owner pledge (`pledged_at`, `rules_version` on `adoption_posts`). Seeing a number needs sign-in and the adopter pledge, recorded once per person and post in `adoption_interests` (with `rules_version`). Changing the rules means bumping `RULES_VERSION` and `LEGAL_UPDATED`.

**Contact numbers never reach the HTML.** Posts are public pages; the number comes from the `revealContact` Server Action (signed-in, live posts, rate-limited). The owner is notified the first time each person asks.

**Posts end on their own.** A post is open for 30 days (renewable), an owner can have 5 open at once, and the daily cron closes expired posts and deletes their photos 7 days after a post ends (30 days if an admin hid it, so the evidence stays for review). Three reports hide a post until an admin looks at it; hide, dismiss and restore go through the usual `/admin/reports` flow.

**Only indirect benefits.** No fee, no boost, no ads on these pages. After a pet finds a home, the owner and adopter are nudged to book a first vet checkup.

## Consequences

- The `adoption_posts` and `adoption_interests` tables (migration `20261128210059_adoption`) must be pushed to the live and demo databases before this reaches `main`.
- `features.adoption` turns the whole thing off: pages 404, the home row, footer links and pet-page button disappear.
- Only open, non-demo posts go in `/sitemap-content.xml`; ended posts are `noindex`.
- The money filter will miss some wording and catch some innocent words; reports and admins cover the gap.
