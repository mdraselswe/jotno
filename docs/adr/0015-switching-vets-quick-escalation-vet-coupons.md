# 0015. Switching vets before a reply, quick help that escalates, vets' own codes

Date: 2026-11-29 · Status: accepted

## Context

A paid chat with no reply waited 60 minutes for the automatic refund, and the owner had no way to reach another vet meanwhile. A vet who couldn't take a chat had no polite way to say so. A ৳99 quick-help question nobody took simply waited. And vets asked for a way to give their own owners a discount. All of these move money between chats and vets, so they must never pay anyone twice or cost Jotno money.

Vets are never punished for not replying: what happened is shown to admins only (the vet's admin page), never to owners.

## Decision

**The money moves with the chat** (`features/payments/server/transfer.ts`, pure rules in `features/payments/transfer.ts`). Moving a chat creates a new consult (`transferred_from`) at the new vet's full fee. Points spent go back, and a follow-up's lower price or a vet's code is dropped. A higher fee asks only for the difference. With a lower fee the rest goes back through the normal refund path, and an equal fee moves at once. The old chat becomes `transferred` in one conditional update: only while it has no reply and no live call. In the same transaction its payments point to the new chat (`payments.moved_to`), the old vet's ledger rows are reversed and the new vet's written. So a reply or a call that lands first always keeps the chat, and a difference already paid then goes back (`transfer_failed`). While a difference is waiting (or an admin is checking its trx id) the old chat's automatic refund waits. The new vet gets a fresh reply window.

**The owner always chooses.** After 15 minutes without a reply (`switchAfterMinutes`), or as soon as the vet says "I can't take this now", the chat shows: keep waiting, vets online now, or take the money back. Vets at the same fee or less are listed first, and a vet's suggestions above those. A vet who hands off shows busy for an hour. An owner who ticked "if this vet can't, give me an equal vet" at booking is moved automatically, once, and only to a vet who costs nothing more. The new vet sees the problem and the owner's photos, never the earlier vet's messages or other chats. Prescriptions are shared only if the owner agreed.

**Quick help escalates** (`features/quick/server/jobs.ts`). After 10 minutes with no answer it is pushed once more, to vets online and to vets with a 24/7 clinic who aren't busy, and the admins are told. From 20 minutes (or once it became a credit) the owner may put the ৳99 toward a full chat with a vet online now, paying only the rest. This uses the same engine (`quick-move.ts`). The question is claimed in one conditional update, so a vet who answers first keeps it and the extra goes back. Nothing of the ৳99 was in the ledger before, so the move writes its charge.

**Vets' own codes** (`vet_coupons`, pure rules in `features/payments/coupon.ts`). A code is an amount or a percent off. It is for anyone or one owner who chatted with the vet, until a date, for a number of chats, and only for that vet's chats. Jotno's commission is always on the **full** fee, so the discount comes out of the vet's share: a code takes at most half the fee and never more than the vet's share. It doesn't add to points or a follow-up's lower price (one saving at a time). A use is held when the chat is booked and given back when it is cancelled, refunded or moved. The ledger's charge is the discounted amount, and its memo names the code.

**Gateway fees.** SSLCommerz charges its percentage on the amount actually paid. With a code that is the discounted amount, so the gateway fee is smaller, and Jotno absorbs it as it already does for every chat. For bKash/Nagad/Rocket sent by hand the owner pays the send charge on top, as today. A code therefore never costs Jotno more than a chat without one.

## Consequences

- A chat's money can be spread over several payments (the first, a difference, a part refund). Refunds use `refundChatMoney`, which never gives back more than each payment still holds. Unit tests cover the money, and `tests/e2e/switch-vet.spec.ts` and `quick-escalation.spec.ts` check the ledger end to end, including the race with a reply.
- New migrations must be pushed to every database: `consult_transfer`, `quick_escalation`, `vet_coupons`.
- The admin vet page shows hand-offs and chats moved away, for the team only.
