import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/infrastructure/db";

/**
 * Sign-in creates the account as soon as a code is requested, so a mistyped
 * email leaves an account nobody can use. Once a day, remove accounts that
 * never entered their code within 7 days and never finished onboarding (their
 * profile goes with them; they can't have orders, chats or payments).
 */
export async function removeUnconfirmedAccounts(): Promise<{ removed: number }> {
  const rows = await db().execute<{ id: string }>(sql`
    delete from auth.users u
    where u.email_confirmed_at is null
      and u.last_sign_in_at is null
      and u.created_at < now() - interval '7 days'
      and not exists (select 1 from public.profiles p where p.id = u.id and p.onboarded)
      -- A person's pets, chats and bookings are never deleted with them (the foreign keys
      -- refuse), so skip anyone who somehow has one rather than fail the whole clean-up.
      and not exists (select 1 from public.patients x where x.owner_id = u.id)
      and not exists (select 1 from public.consults x where x.owner_id = u.id)
      and not exists (select 1 from public.appointments x where x.owner_id = u.id)
      and not exists (select 1 from public.quick_requests x where x.owner_id = u.id)
      and not exists (select 1 from public.reviews x where x.owner_id = u.id)
    returning u.id
  `);
  return { removed: rows.length };
}
