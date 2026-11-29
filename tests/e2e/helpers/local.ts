import { expect, type Page } from "@playwright/test";
import postgres from "postgres";

/**
 * Helpers for signed-in flows against the local Supabase stack (`pnpm db:start`):
 * sign in through the real email-code form, reading the code from Mailpit, and
 * set up rows directly in Postgres. Tests that use these skip when the local
 * stack isn't running.
 */
// The local stack's fixed ports (supabase/config.toml).
const MAILPIT = "http://127.0.0.1:54324";
export const DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export async function localStackUp(): Promise<boolean> {
  try {
    const res = await fetch(`${MAILPIT}/api/v1/messages?limit=1`, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

export function sql() {
  return postgres(DATABASE_URL, { max: 2, onnotice: () => undefined });
}

interface MailList {
  messages: { ID: string; To: { Address: string }[]; Created: string }[];
}

async function latestCode(email: string, after: number): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=5`);
    const list = (await res.json()) as MailList;
    const fresh = list.messages.find((m) => new Date(m.Created).getTime() >= after - 1000);
    if (fresh) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${fresh.ID}`)).json()) as { Text: string };
      const code = /\b(\d{6})\b/.exec(msg.Text)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no sign-in code for ${email}`);
}

/** Signs in with the email code form (English pages). */
export async function signIn(page: Page, email: string, next = "/en/account/") {
  // Repeated local runs would hit the app's 5-codes-per-15-minutes limit.
  const db = sql();
  try {
    await db`delete from public.rate_limits where key like ${"otp:%"} or key like ${"verify:%"}`;
  } finally {
    await db.end();
  }
  // Keep the install-the-app card from popping up over the page.
  await page.addInitScript(() => localStorage.setItem("jotno:install-dismissed", String(Date.now())));
  await page.goto(`/en/login/?next=${encodeURIComponent(next)}`);
  const sentAt = Date.now();
  // Typed before the page hydrates, the email is wiped: fill and send until the code box shows.
  // A slow send can show the code box after the check gave up: then it's done, don't send again.
  await expect(async () => {
    if (await page.locator("#login-code").isVisible()) return;
    await page.locator("#login-email").fill(email, { timeout: 5_000 });
    await page.getByRole("button", { name: "Send me a code" }).click({ timeout: 5_000 });
    await expect(page.locator("#login-code")).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: 60_000 });
  const code = await latestCode(email, sentAt);
  await page.locator("#login-code").fill(code);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login\//, { timeout: 20_000 });
}

/** An open (paid) consult between a demo owner and a demo vet. Returns its id. */
export async function openConsult(ownerEmail: string, vetEmail: string): Promise<string> {
  const db = sql();
  try {
    const rows = await db<{ id: string }[]>`
      insert into public.consults (owner_id, provider_id, status, fee, commission, summary, opened_at, closes_at)
      select o.id, p.id, 'active', 50000, 5000, 'E2E: my cat is limping since yesterday.', now(), now() + interval '24 hours'
      from public.profiles o, public.providers p
      join public.profiles vp on vp.id = p.profile_id
      where o.email = ${ownerEmail} and vp.email = ${vetEmail}
      returning id`;
    const id = rows[0]?.id;
    if (!id) throw new Error("could not create a consult");
    await db`insert into public.messages (consult_id, sender_id, body) values (${id}, null, 'system:opened')`;
    return id;
  } finally {
    await db.end();
  }
}

/**
 * An ended consult the vet answered: a message each way and a prescription
 * (check again in 7 days), about the owner's first pet. Returns its id.
 */
export async function closedConsult(ownerEmail: string, vetEmail: string): Promise<string> {
  const db = sql();
  try {
    // Repeated local runs would hit the 10-chats-an-hour limit when booking the follow-up.
    await db`delete from public.rate_limits where key like ${"consult:%"}`;
    const rows = await db<{ id: string; owner_id: string; vet_profile: string; provider_id: string }[]>`
      insert into public.consults (owner_id, provider_id, patient_id, status, fee, commission, summary,
        opened_at, first_reply_at, closes_at, closed_at, close_reason, created_at)
      select o.id, p.id, (select id from public.patients pt where pt.owner_id = o.id order by created_at limit 1),
        'closed', 50000, 5000, 'E2E: my cat limps on the left front leg.',
        now() - interval '3 days', now() - interval '3 days' + interval '10 minutes',
        now() - interval '2 days', now() - interval '2 days', 'time', now() - interval '3 days'
      from public.profiles o, public.providers p
      join public.profiles vp on vp.id = p.profile_id
      where o.email = ${ownerEmail} and vp.email = ${vetEmail}
      returning id, owner_id, provider_id, (select profile_id from public.providers where id = provider_id) as vet_profile`;
    const c = rows[0];
    if (!c) throw new Error("could not create a consult");
    await db`
      insert into public.messages (consult_id, sender_id, body, created_at) values
        (${c.id}, ${c.owner_id}, 'E2E owner: she started limping yesterday.', now() - interval '3 days'),
        (${c.id}, ${c.vet_profile}, 'E2E vet: rest her for a week and watch the swelling.', now() - interval '3 days' + interval '10 minutes')`;
    await db`
      insert into public.prescriptions (consult_id, provider_id, patient_id, diagnosis, items, advice, follow_up_days, created_at, updated_at)
      select ${c.id}, ${c.provider_id}, patient_id, 'E2E diagnosis: mild sprain',
        '[{"name":"Meloxicam 0.5 mg","dose":"1 tablet","frequency":"once a day","days":5}]'::jsonb,
        'Keep her indoors.', 7, now() - interval '2 days', now() - interval '2 days'
      from public.consults where id = ${c.id}`;
    return c.id;
  } finally {
    await db.end();
  }
}

/** Marks a consult waiting for payment as paid and open (what a confirmed payment does). */
export async function markConsultPaid(id: string): Promise<void> {
  const db = sql();
  try {
    await db`update public.consults set status = 'active', opened_at = now(), closes_at = now() + interval '24 hours' where id = ${id}`;
    await db`insert into public.messages (consult_id, sender_id, body) values (${id}, null, 'system:opened')`;
  } finally {
    await db.end();
  }
}

/** Removes the consults `openConsult` made (calls and messages go with them). */
export async function removeTestConsults(): Promise<void> {
  const db = sql();
  try {
    await db`delete from public.consults where summary like ${"E2E:%"}`;
  } finally {
    await db.end();
  }
}
