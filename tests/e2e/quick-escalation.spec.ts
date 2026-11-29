import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { localStackUp, removeTestConsults, signIn, sql } from "./helpers/local";

/**
 * A quick-help question nobody answers: one more push (and the team told),
 * then the owner may put the ৳99 toward a full chat with a vet online now,
 * paying only the rest. A vet who answers first keeps the question and the
 * extra goes back. Needs the local stack.
 */
const OWNER = "owner@demo.jotno.test";
const VETS = ["arif@demo.jotno.test", "ayesha@demo.jotno.test", "sadia@demo.jotno.test"];
const ADMIN = "admin@demo.jotno.test";

const sessions = new Map<string, Awaited<ReturnType<BrowserContext["storageState"]>>>();
async function person(browser: Browser, email: string, path: string): Promise<Page> {
  const saved = sessions.get(email);
  const ctx = await browser.newContext(saved ? { storageState: saved } : {});
  const page = await ctx.newPage();
  if (saved) {
    await page.addInitScript(() => localStorage.setItem("jotno:install-dismissed", String(Date.now())));
  } else {
    await signIn(page, email, path);
    sessions.set(email, await ctx.storageState());
  }
  await page.goto(path);
  return page;
}

type Db = ReturnType<typeof sql>;
async function exec<T>(run: (db: Db) => Promise<T>): Promise<T> {
  const db = sql();
  try {
    return await run(db);
  } finally {
    await db.end();
  }
}

function cronSecret(): string | null {
  try {
    return /^CRON_SECRET=(.+)$/m.exec(readFileSync(".env.local", "utf8"))?.[1]?.trim() ?? null;
  } catch {
    return null;
  }
}

/** An open quick-help question, paid ৳99 by hand, asked `minutesAgo`. */
async function openQuestion(minutesAgo: number): Promise<string> {
  return exec(async (db) => {
    const [q] = await db<{ id: string }[]>`
      insert into public.quick_requests (owner_id, summary, status, fee, commission, opened_at, created_at)
      select id, 'E2E: my dog ate chocolate an hour ago, what do I do?', 'open', 9900, 2900,
        now() - make_interval(mins => ${minutesAgo}), now() - make_interval(mins => ${minutesAgo})
      from public.profiles where email = ${OWNER}
      returning id`;
    if (!q) throw new Error("no question");
    const [p] = await db<{ id: string }[]>`
      insert into public.payments (user_id, purpose, ref_id, amount, gateway, status, paid_at, payer_phone)
      select owner_id, 'quick', id, 9900, 'manual', 'paid', now(), '01700000000' from public.quick_requests where id = ${q.id}
      returning id`;
    if (!p) throw new Error("no payment");
    await db`update public.quick_requests set payment_id = ${p.id} where id = ${q.id}`;
    return q.id;
  });
}

const sumOf = (
  rows: { kind: string; provider_id: string; total: number }[],
  kind: string,
  providerId?: string,
) =>
  rows
    .filter((r) => r.kind === kind && (providerId === undefined || r.provider_id === providerId))
    .reduce((n, r) => n + r.total, 0);

test.describe("quick help nobody answers", () => {
  test.describe.configure({ mode: "serial" });
  let saved: { id: string; available_now: boolean; available_until: Date | null; busy_until: Date | null }[] =
    [];
  test.beforeEach(async ({}, info) => {
    test.skip(info.project.name !== "desktop", "one run is enough");
    test.skip(!(await localStackUp()), "local Supabase isn't running");
    await exec(async (db) => {
      if (saved.length === 0)
        saved = await db`select p.id, p.available_now, p.available_until, p.busy_until from public.providers p
          join public.profiles vp on vp.id = p.profile_id where vp.email in ${db(VETS)}`;
      await db`delete from public.rate_limits where key like ${"switch:%"}`;
      await db`update public.providers set available_now = true, available_until = now() + interval '3 hours',
        busy_until = null where id in ${db(saved.map((v) => v.id))}`;
    });
  });
  test.afterAll(async () => {
    if (!(await localStackUp()) || saved.length === 0) return;
    await exec(async (db) => {
      for (const v of saved)
        await db`update public.providers set available_now = ${v.available_now}, available_until = ${v.available_until},
          busy_until = ${v.busy_until} where id = ${v.id}`;
      const qs = db`select id from public.quick_requests where summary like ${"E2E:%"}`;
      const cs = db`select id from public.consults where summary like ${"E2E:%"}`;
      await db`delete from public.ledger_entries where ref_id in (${cs})`;
      const pays = await db<{ id: string }[]>`select id from public.payments
        where ref_id in (${qs}) or ref_id in (${cs}) or moved_to in (${cs})`;
      await db`update public.quick_requests set payment_id = null where id in (${qs})`;
      await db`update public.consults set from_quick = null where from_quick in (${qs})`;
      await db`delete from public.quick_requests where summary like ${"E2E:%"}`;
      if (pays.length > 0) await db`delete from public.payments where id in ${db(pays.map((p) => p.id))}`;
      // What these runs sent (local stack only).
      await db`delete from public.notifications where (kind = 'quick.waiting' and data->>'body' like ${"E2E:%"})
        or (kind in ('quick.convertOffer', 'quick.new') and created_at > now() - interval '1 hour')`;
    });
    await removeTestConsults();
  });

  test("pushed once more at 10 minutes, the owner offered a full chat at 20", async ({ request }) => {
    const secret = cronSecret();
    test.skip(!secret, "no CRON_SECRET in .env.local");
    const id = await openQuestion(21);
    const cron = async () =>
      expect(
        (
          await request.post("/api/cron/frequent/", { headers: { authorization: `Bearer ${secret}` } })
        ).status(),
      ).toBe(200);
    await cron();
    await cron(); // each step happens once
    const seen = await exec(async (db) => {
      const [q] = await db<{ status: string; repushed: boolean; offered: boolean }[]>`
        select status, repushed_at is not null as repushed, convert_offered_at is not null as offered
        from public.quick_requests where id = ${id}`;
      const [n] = await db<{ admins: number; owner: number }[]>`
        select count(*) filter (where kind = 'quick.waiting' and data->>'body' like ${"E2E: my dog%"})::int as admins,
          count(*) filter (where kind = 'quick.convertOffer' and data->>'url' like ${`%${id}%`})::int as owner
        from public.notifications`;
      const [a] = await db<
        { n: number }[]
      >`select count(*)::int as n from public.profiles where role = 'admin'`;
      return { q, n, adminCount: a?.n ?? 0 };
    });
    expect(seen.q).toEqual({ status: "open", repushed: true, offered: true });
    expect(seen.n?.admins).toBe(seen.adminCount);
    expect(seen.n?.owner).toBe(1);
  });

  test("the ৳99 counts toward a full chat; a vet who answers first keeps the question", async ({
    browser,
  }) => {
    test.setTimeout(200_000);
    const ayesha = await exec(async (db) => {
      const [v] = await db<{ id: string }[]>`select p.id from public.providers p
        join public.profiles vp on vp.id = p.profile_id where vp.email = 'ayesha@demo.jotno.test'`;
      return v?.id ?? "";
    });
    const owner = await person(browser, OWNER, "/en/account/");
    const admin = await person(browser, ADMIN, "/en/admin/payments/");

    /** Owner picks Dr. Ayesha (৳300) for a question paid ৳99: lands on the ৳201 payment, sends a trx id. */
    async function toAyesha(id: string, trx: string): Promise<string> {
      await owner.goto(`/en/account/quick/${id}/`);
      const panel = owner.getByRole("region", { name: "Talk to a vet online now" });
      await expect(panel).toBeVisible({ timeout: 20_000 });
      const row = panel.getByRole("listitem").filter({ hasText: "Dr. Ayesha Siddika" });
      await expect(row).toContainText(/Pay (৳|BDT\s?)201 more/);
      const { violations } = await new AxeBuilder({ page: owner })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual(
        [],
      );
      await expect(async () => {
        await row.getByRole("button", { name: /Choose/ }).click();
        await expect(owner).toHaveURL(/\/pay\//, { timeout: 5_000 });
      }).toPass({ timeout: 30_000 });
      return exec(async (db) => {
        const [n] = await db<{ id: string }[]>`select id from public.consults where from_quick = ${id}`;
        if (!n) throw new Error("no new chat");
        await db`update public.payments set status = 'review', gateway_tx_id = ${`bkash:${trx}`}, payer_phone = '01700000000',
          submitted_at = now() where ref_id = ${n.id} and purpose = 'consult'`;
        return n.id;
      });
    }
    async function approve(trx: string) {
      const row = admin.locator("main li").filter({ hasText: trx });
      // The queue may not show it on the first load: read the page again until it does.
      await expect(async () => {
        await admin.goto("/en/admin/payments/");
        await expect(row).toBeVisible({ timeout: 5_000 });
      }).toPass({ timeout: 60_000 });
      await row.getByRole("button", { name: "Found it, approve" }).click();
      await expect(admin.getByText("Saved")).toBeVisible({ timeout: 15_000 });
    }

    // 1. Waited 20 minutes: the chat starts once the rest is paid; the money is in the ledger once.
    const first = await openQuestion(21);
    const trx1 = `E2E${Date.now()}Q`;
    const n1 = await toAyesha(first, trx1);
    await approve(trx1);
    const moved = await exec(async (db) => {
      const [q] = await db<{ status: string; consult_id: string }[]>`
        select status, consult_id from public.quick_requests where id = ${first}`;
      const [n] = await db<{ status: string; provider_id: string; fee: number }[]>`
        select status, provider_id, fee from public.consults where id = ${n1}`;
      const pays = await db<{ purpose: string; amount: number; moved_to: string | null }[]>`
        select purpose::text, amount, moved_to from public.payments
        where ref_id in (${first}, ${n1}) order by amount`;
      const rows = await db<{ kind: string; provider_id: string; total: number }[]>`
        select kind::text, provider_id, sum(amount)::int as total from public.ledger_entries
        where ref_id = ${n1} group by kind, provider_id`;
      return { q, n, pays, rows };
    });
    expect(moved.q).toEqual({ status: "used", consult_id: n1 });
    expect(moved.n).toEqual({ status: "active", provider_id: ayesha, fee: 30_000 });
    expect(moved.pays).toEqual([
      { purpose: "quick", amount: 9_900, moved_to: n1 },
      { purpose: "consult", amount: 20_100, moved_to: n1 },
    ]);
    expect(sumOf(moved.rows, "charge")).toBe(30_000);
    expect(sumOf(moved.rows, "refund")).toBe(0);
    expect(sumOf(moved.rows, "vet_payable", ayesha) + sumOf(moved.rows, "commission", ayesha)).toBe(30_000);

    // The question points to the chat; the chat says where it came from.
    await owner.goto(`/en/account/quick/${first}/`);
    await expect(owner.getByText("Your question became a full chat")).toBeVisible({ timeout: 15_000 });
    await owner.getByRole("link", { name: "Open the chat" }).click();
    await expect(owner).toHaveURL(new RegExp(n1));
    await expect(owner.getByText("Started from your quick-help question", { exact: true })).toBeVisible({
      timeout: 15_000,
    });

    // 2. A vet answers before the rest is approved: the question stays theirs, the ৳201 goes back.
    const second = await openQuestion(21);
    const trx2 = `E2E${Date.now()}R`;
    const n2 = await toAyesha(second, trx2);
    await exec(
      (db) =>
        db`update public.quick_requests set status = 'claimed', claimed_at = now() where id = ${second}`,
    );
    await approve(trx2);
    const kept = await exec(async (db) => {
      const [q] = await db<
        { status: string }[]
      >`select status from public.quick_requests where id = ${second}`;
      const [n] = await db<{ status: string }[]>`select status from public.consults where id = ${n2}`;
      const [p] = await db<{ status: string; note: string }[]>`
        select status, note from public.payments where ref_id = ${n2} and purpose = 'consult'`;
      const [l] = await db<
        { n: number }[]
      >`select count(*)::int as n from public.ledger_entries where ref_id = ${n2}`;
      return { q: q?.status, n: n?.status, p, ledger: l?.n };
    });
    expect(kept).toEqual({
      q: "claimed",
      n: "cancelled",
      p: { status: "refund_due", note: "transfer_failed" },
      ledger: 0,
    });
  });

  test("too early, nothing to switch to yet", async ({ browser }) => {
    const id = await openQuestion(5);
    const owner = await person(browser, OWNER, `/en/account/quick/${id}/`);
    await expect(owner.getByText("Waiting for a vet")).toBeVisible({ timeout: 15_000 });
    await expect(owner.getByRole("region", { name: "Talk to a vet online now" })).toHaveCount(0);
  });
});
