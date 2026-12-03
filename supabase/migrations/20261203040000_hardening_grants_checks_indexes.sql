-- Hardening after the 2026-12-03 database review. Written by hand; nothing in the app
-- depends on it, so it can be applied any time after the code ships.
--
-- 1. Browser roles get only what the browser uses. Supabase's default privileges gave
--    anon and authenticated full access to every table created after platform.sql; RLS
--    with no policy was the only wall. The browser reads just two things directly:
--    chat messages (Realtime postgres_changes, policy below) and, inside that policy,
--    the consult's participants.
-- 2. CHECK constraints for money, stock and ratings (NOT VALID: they hold for every new or
--    changed row without scanning old ones; run VALIDATE later if you want old rows checked).
-- 3. Indexes for the cron jobs, admin lists, shop and chat inbox that were full scans.
--    Tables are small, so plain CREATE INDEX under a lock timeout is fine.

set lock_timeout = '5s';

-- 1. Grants ----------------------------------------------------------------------------

alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, public;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from anon, public;

-- What the chat needs: its messages (RLS: participants only) and, for that policy, who is in it.
grant select on public.messages to authenticated;
grant select (id, owner_id, provider_id, status) on public.consults to authenticated;
grant execute on function public.my_provider_ids() to authenticated;
grant execute on function public.is_consult_participant(text) to authenticated;
grant execute on function public.is_own_user_topic(text) to authenticated;

-- The browser listens to messages only; consults rows (fees, commission) don't need broadcasting.
do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'consults'
  ) then
    alter publication supabase_realtime drop table public.consults;
  end if;
end $$;

-- 2. Checks ----------------------------------------------------------------------------

alter table public.order_items add constraint order_items_qty_chk check (qty > 0) not valid;
alter table public.order_items add constraint order_items_price_chk check (price >= 0) not valid;
alter table public.payments add constraint payments_amount_chk check (amount >= 0 and fee >= 0) not valid;
alter table public.products add constraint products_price_stock_chk check (price >= 0 and stock >= 0) not valid;
alter table public.payouts add constraint payouts_amount_chk check (amount > 0) not valid;
alter table public.reviews add constraint reviews_rating_chk check (rating between 1 and 5) not valid;
alter table public.coupons add constraint coupons_used_chk check (used >= 0) not valid;

-- 3. Indexes ---------------------------------------------------------------------------

-- Cron (every 5 minutes): open chats, follow-up offer reminders, visit reminders.
create index if not exists consults_active_idx on public.consults (opened_at) where status = 'active';
create index if not exists consults_offer_remind_idx on public.consults (closed_at)
  where status = 'closed' and offer_fee is not null and offer_reminded_at is null;
create index if not exists appointments_remind_idx on public.appointments (starts_at)
  where status = 'confirmed' and reminded_at is null;

-- Admin: consults list, reports per consult, recent payments, audit filters.
create index if not exists consults_admin_list_idx on public.consults (created_at desc, id desc)
  where status in ('active', 'closed', 'refunded');
create index if not exists reports_entity_idx on public.reports (entity, entity_id);
create index if not exists payments_recent_idx on public.payments (reviewed_at desc, paid_at desc)
  where status in ('paid', 'refunded');
create index if not exists audit_action_idx on public.audit_log (action);

-- Shop: order lines by order and by product ("sold" counts on the catalogue).
create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists order_items_product_idx on public.order_items (product_id);

-- Every notification looks up the person's devices.
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- Chat inbox unread counts.
create index if not exists messages_unread_idx on public.messages (consult_id)
  where read_at is null and sender_id is not null;

-- Ledger rows by consult/order and by payment (closing a chat, payouts).
create index if not exists ledger_ref_idx on public.ledger_entries (ref_id);
create index if not exists ledger_payment_idx on public.ledger_entries (payment_id);

-- Questions list (visible ones, newest first).
create index if not exists questions_visible_idx on public.questions (created_at desc) where status <> 'hidden';
create index if not exists questions_species_visible_idx on public.questions (species_id, created_at desc)
  where status <> 'hidden';

-- Foreign keys that deletes and per-person pages look up.
create index if not exists messages_sender_idx on public.messages (sender_id);
create index if not exists payments_user_idx on public.payments (user_id);
create index if not exists consults_patient_idx on public.consults (patient_id);
create index if not exists appointments_patient_idx on public.appointments (patient_id);
create index if not exists quick_requests_patient_idx on public.quick_requests (patient_id);
create index if not exists reviews_owner_idx on public.reviews (owner_id);
create index if not exists payouts_provider_idx on public.payouts (provider_id);
create index if not exists featured_slots_provider_idx on public.featured_slots (provider_id);
create index if not exists articles_provider_idx on public.articles (provider_id);

reset lock_timeout;
