# 0014. Follow-up chats: linked to the earlier chat, priced by the vet within Jotno's limits

Date: 2026-11-29 · Status: accepted

## Context

A paid chat closes after 24 hours (or when the vet ends it). When the vet said "check again in a week", the owner had to book a new chat that knew nothing of the old one: the vet asked everything again and couldn't see their own prescription. Vets also asked for a lower price for a check-up chat, but a free or very cheap follow-up would give Jotno nothing and make it easy to move every chat to "follow-up" and take the money outside the platform.

Reopening the old chat was considered and rejected: the reply window, the automatic refund, the ledger rows, the one review per chat and the payout date are all per consult.

## Decision

**A follow-up is a new consult linked to the old one** (`consults.follow_up_of`). It is only for a chat that ended after the vet answered (never a refunded one), the same owner, the same vet and the same pet (`followUpBlock` in `features/consults/follow-up.ts`). It has its own payment, reply window, refund and review, like any chat.

**Both sides see the earlier chat inside the new one.** The follow-up opens with a card: the problem then, the prescription (diagnosis, medicines, advice, the check-again day) and the earlier messages, read-only. The vet's pinned case lists their own earlier chats with this owner and pet. An admin sees the chain on `/admin/consults/[id]`, never the earlier messages without a reading grant.

**The vet sets the follow-up price; Jotno sets the limits** (`business.consult.followUp`, pure rules in `features/consults/follow-up-price.ts`):

- The vet's follow-up fee is at least 30% of their chat fee and at least ৳100, at most the chat fee. Blank means "no lower price" (follow-ups then cost the full fee). There is no free follow-up.
- The lower price holds for the vet's days (3–30, default 7) after the chat ends. When the vet's prescription says "check again in N days", it holds until N + 3 days, never past 30.
- The offer is **locked when the chat is booked** (`offer_fee`, `offer_days`), and the booking page says it. A later change to the vet's settings doesn't change what the owner was promised.
- One lower-price follow-up per chat (`discounted`, partial unique index). A refunded or cancelled one gives it back. A lower-price follow-up carries no offer of its own, so cheap follow-ups can't chain; a full-price one does.
- Jotno keeps at least ৳20 from every follow-up (`minCommission`). Points can't be used on a lower-price follow-up, because they come out of Jotno's commission.

**Reminders.** The cron reminds the owner on the prescription's check-again day and the day before the lower price ends. Each reminder is sent once (`follow_up_reminded_at`, `offer_reminded_at`). The vet can also ask for a follow-up from an ended chat, which notifies the owner once.

## Consequences

- Migrations `20261129095311_consult_follow_ups` and the follow-up pricing migration must be pushed to the live and demo databases before this reaches `main`.
- Chats booked before this have no offer: their follow-ups cost the full fee.
- Changing the limits is a config change in `src/config/business.ts`; offers already locked keep their price.
