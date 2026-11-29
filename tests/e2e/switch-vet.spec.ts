import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { localStackUp, openConsult, removeTestConsults, signIn, sql } from "./helpers/local";

/**
 * A chat with no reply moves to another vet and the money moves with it:
 * the owner switching, the vet handing off, a difference to pay, and a reply
 * that lands first. Checks the ledger never pays twice. Needs the local stack.
 */
const OWNER = "owner@demo.jotno.test";
const VET = "arif@demo.jotno.test";
const OTHER = "ayesha@demo.jotno.test"; // ৳300
const PRICIER = "sadia@demo.jotno.test"; // ৳350
const ADMIN = "admin@demo.jotno.test";
const VETS = [VET, OTHER, PRICIER];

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

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.help} ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

function cronSecret(): string | null {
  try {
    return /^CRON_SECRET=(.+)$/m.exec(readFileSync(".env.local", "utf8"))?.[1]?.trim() ?? null;
  } catch {
    return null;
  }
}

interface VetState {
  id: string;
  email: string;
  available_now: boolean;
  available_until: Date | null;
  duty_start: number | null;
  duty_end: number | null;
  busy_until: Date | null;
}
const vetStates = () =>
  exec(
    (db) => db<VetState[]>`
      select p.id, vp.email, p.available_now, p.available_until, p.duty_start, p.duty_end, p.busy_until
      from public.providers p join public.profiles vp on vp.id = p.profile_id where vp.email in ${db(VETS)}`,
  );
const vetId = async (email: string) => {
  const v = (await vetStates()).find((x) => x.email === email);
  if (!v) throw new Error(`no demo vet ${email}`);
  return v.id;
};

/** An open chat, paid `paid` by hand (bKash checked), with the ledger rows a paid chat gets. */
async function paidChat(paid: number, minutesAgo: number): Promise<string> {
  const id = await openConsult(OWNER, VET);
  const commission = paid / 10;
  await exec(async (db) => {
    await db`update public.consults set fee = ${paid}, commission = ${commission},
      opened_at = now() - make_interval(mins => ${minutesAgo}) where id = ${id}`;
    const [p] = await db<{ id: string }[]>`
      insert into public.payments (user_id, purpose, ref_id, amount, gateway, status, paid_at, payer_phone)
      select owner_id, 'consult', id, ${paid}, 'manual', 'paid', now(), '01700000000' from public.consults where id = ${id}
      returning id`;
    if (!p) throw new Error("no payment");
    await db`insert into public.ledger_entries (kind, provider_id, payment_id, ref_id, amount, available_at, memo)
      select k.kind::ledger_kind, c.provider_id, ${p.id}, c.id, k.amount, case when k.kind = 'vet_payable' then c.closes_at end, 'consult'
      from public.consults c, (values ('charge', ${paid}::int), ('commission', ${commission}::int), ('vet_payable', ${paid - commission}::int)) as k(kind, amount)
      where c.id = ${id}`;
  });
  return id;
}

/** Sums of ledger rows for these chats, by kind and vet. */
const ledger = (ids: string[]) =>
  exec(
    (db) => db<{ kind: string; provider_id: string; total: number }[]>`
      select kind::text, provider_id, sum(amount)::int as total from public.ledger_entries
      where ref_id in ${db(ids)} group by kind, provider_id`,
  );
const sumOf = (rows: Awaited<ReturnType<typeof ledger>>, kind: string, providerId?: string) =>
  rows
    .filter((r) => r.kind === kind && (providerId === undefined || r.provider_id === providerId))
    .reduce((n, r) => n + r.total, 0);

test.describe("switching vets", () => {
  test.describe.configure({ mode: "serial" });
  let saved: VetState[] = [];
  test.beforeEach(async ({}, info) => {
    test.skip(info.project.name !== "desktop", "one run is enough");
    test.skip(!(await localStackUp()), "local Supabase isn't running");
    if (saved.length === 0) saved = await vetStates();
    // Only these three are online; nobody is busy.
    await exec(async (db) => {
      await db`delete from public.rate_limits where key like ${"switch:%"} or key like ${"handoff:%"}`;
      await db`update public.providers set available_now = false where available_now and id not in ${db(saved.map((v) => v.id))}`;
      await db`update public.providers set available_now = true, available_until = now() + interval '3 hours',
        duty_start = null, duty_end = null, busy_until = null where id in ${db(saved.map((v) => v.id))}`;
    });
  });
  test.afterAll(async () => {
    if (!(await localStackUp()) || saved.length === 0) return;
    await exec(async (db) => {
      for (const v of saved)
        await db`update public.providers set available_now = ${v.available_now}, available_until = ${v.available_until},
          duty_start = ${v.duty_start}, duty_end = ${v.duty_end}, busy_until = ${v.busy_until} where id = ${v.id}`;
      const ids = db`select id from public.consults where summary like ${"E2E:%"}`;
      await db`delete from public.ledger_entries where ref_id in (${ids})`;
      await db`delete from public.payments where ref_id in (${ids}) or moved_to in (${ids})`;
      await db`delete from public.notifications where kind in ('consult.handoff', 'consult.switchOffer', 'consult.moved')`;
    });
    await removeTestConsults();
  });

  test("no reply after 15 minutes: the owner moves to a cheaper vet and the rest comes back", async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const id = await paidChat(50_000, 16);
    const [arif, ayesha] = [await vetId(VET), await vetId(OTHER)];

    const owner = await person(browser, OWNER, `/en/chat/${id}/`);
    const panel = owner.getByRole("region", { name: "No reply yet" });
    await expect(panel).toBeVisible({ timeout: 20_000 });
    const row = panel.getByRole("listitem").filter({ hasText: "Dr. Ayesha Siddika" });
    await expect(row).toContainText(/(৳|BDT\s?)200 comes back/);
    await axe(owner);
    await expect(async () => {
      await row.getByRole("button", { name: /Choose/ }).click();
      await expect(owner).not.toHaveURL(new RegExp(id), { timeout: 5_000 });
    }).toPass({ timeout: 30_000 });
    // The new chat says where it came from (a line in the conversation).
    await expect(owner.getByText("Moved here from another vet", { exact: true })).toBeVisible({
      timeout: 15_000,
    });

    const after = await exec(async (db) => {
      const [o] = await db<{ status: string }[]>`select status from public.consults where id = ${id}`;
      const [n] = await db<{ id: string; status: string; provider_id: string; fee: number }[]>`
        select id, status, provider_id, fee from public.consults where transferred_from = ${id}`;
      const pays = await db<
        { amount: number; status: string; refund_of: string | null; moved_to: string | null }[]
      >`
        select amount, status, refund_of, moved_to from public.payments where ref_id in (${id}, ${n?.id ?? id}) order by created_at`;
      return { o: o?.status, n, pays };
    });
    expect(after.o).toBe("transferred");
    expect(after.n).toMatchObject({ status: "active", provider_id: ayesha, fee: 30_000 });
    const nid = after.n?.id ?? "";
    // The money moved with the chat; ৳200 waits for an admin to send it back (manual wallets).
    expect(after.pays).toEqual([
      { amount: 50_000, status: "paid", refund_of: null, moved_to: nid },
      { amount: 20_000, status: "refund_due", refund_of: expect.any(String), moved_to: null },
    ]);
    const rows = await ledger([id, nid]);
    expect(sumOf(rows, "vet_payable", arif)).toBe(0);
    expect(sumOf(rows, "commission", arif)).toBe(0);
    expect(sumOf(rows, "vet_payable", ayesha)).toBe(27_000);
    expect(sumOf(rows, "commission", ayesha)).toBe(3_000);
    expect(sumOf(rows, "charge") - sumOf(rows, "refund")).toBe(30_000);

    // The old chat points to the new one.
    await owner.goto(`/en/chat/${id}/`);
    await expect(owner.getByText("This chat moved to Dr. Ayesha Siddika.")).toBeVisible({ timeout: 15_000 });
    await expect(owner.getByRole("link", { name: "Open the new chat" })).toHaveAttribute(
      "href",
      new RegExp(nid),
    );
  });

  test("the vet hands off: the owner chooses at once and can take the money back", async ({ browser }) => {
    test.setTimeout(150_000);
    const id = await paidChat(40_000, 2);
    const [arif, ayesha] = [await vetId(VET), await vetId(OTHER)];

    const vet = await person(browser, VET, `/en/chat/${id}/`);
    const cant = vet.getByRole("button", { name: "I can't take this now" });
    await expect(cant).toBeVisible({ timeout: 20_000 });
    await expect(async () => {
      await cant.click();
      await expect(vet.getByRole("dialog")).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
    const dialog = vet.getByRole("dialog");
    await dialog.getByRole("checkbox").first().waitFor();
    await dialog.locator("label").filter({ hasText: "Dr. Ayesha Siddika" }).getByRole("checkbox").click();
    await axe(vet);
    await dialog.getByRole("button", { name: "Hand it off" }).click();
    await expect(vet.getByText("You said you can't take this chat.")).toBeVisible({ timeout: 15_000 });

    const handed = await exec(async (db) => {
      const [c] = await db<{ handoff_to: string[]; handed: boolean }[]>`
        select handoff_to, handoff_at is not null as handed from public.consults where id = ${id}`;
      const [p] = await db<
        { busy: boolean }[]
      >`select busy_until > now() as busy from public.providers where id = ${arif}`;
      return { ...c, busy: p?.busy };
    });
    expect(handed).toEqual({ handoff_to: [ayesha], handed: true, busy: true });

    const owner = await person(browser, OWNER, `/en/chat/${id}/`);
    const panel = owner.getByRole("region", { name: "Dr. Arifur Rahman can't take this right now" });
    await expect(panel).toBeVisible({ timeout: 20_000 });
    // The vet's suggestion comes first.
    await expect(panel.getByRole("listitem").first()).toContainText("Suggested by Dr. Arifur Rahman");
    await axe(owner);
    await panel.getByRole("button", { name: "Take my money back" }).click();
    await owner.getByRole("dialog").getByRole("button", { name: "Take my money back" }).click();
    await expect(owner.getByText("This chat closed with a full refund.", { exact: false })).toBeVisible({
      timeout: 15_000,
    });
    const done = await exec(async (db) => {
      const [c] = await db<{ status: string; close_reason: string }[]>`
        select status, close_reason from public.consults where id = ${id}`;
      const [p] = await db<{ status: string; note: string }[]>`
        select status, note from public.payments where ref_id = ${id}`;
      return { ...c, pay: p };
    });
    expect(done).toEqual({
      status: "refunded",
      close_reason: "vet_handoff",
      pay: { status: "refund_due", note: "vet_handoff" },
    });
    const rows = await ledger([id]);
    expect(sumOf(rows, "vet_payable", arif)).toBe(0);
  });

  test("a pricier vet: the owner pays only the difference; a reply that lands first keeps the chat", async ({
    browser,
    request,
  }) => {
    test.setTimeout(200_000);
    const secret = cronSecret();
    test.skip(!secret, "no CRON_SECRET in .env.local");
    const sadia = await vetId(PRICIER);
    const owner = await person(browser, OWNER, "/en/account/");
    const admin = await person(browser, ADMIN, "/en/admin/payments/");

    /** Owner picks Dr. Sadia (৳350) for a chat paid ৳300: lands on the ৳50 payment, sends a trx id. */
    async function switchToSadia(id: string, trx: string): Promise<string> {
      await owner.goto(`/en/chat/${id}/`);
      const row = owner
        .getByRole("region", { name: "No reply yet" })
        .getByRole("listitem")
        .filter({ hasText: "Dr. Sadia Rahman" });
      await expect(row).toContainText(/Pay (৳|BDT\s?)50 more/, { timeout: 20_000 });
      await expect(async () => {
        await row.getByRole("button", { name: /Choose/ }).click();
        await expect(owner).toHaveURL(/\/pay\//, { timeout: 5_000 });
      }).toPass({ timeout: 30_000 });
      return exec(async (db) => {
        const [n] = await db<{ id: string }[]>`select id from public.consults where transferred_from = ${id}`;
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

    // 1. The difference is paid: the chat moves, the extra ৳50 is a charge, the new vet starts fresh.
    const first = await paidChat(30_000, 16);
    const trx1 = `E2E${Date.now()}A`;
    const n1 = await switchToSadia(first, trx1);
    // While the difference is being checked, the old chat's automatic refund waits.
    await exec(
      (db) => db`update public.consults set opened_at = now() - interval '61 minutes' where id = ${first}`,
    );
    expect(
      (
        await request.post("/api/cron/frequent/", { headers: { authorization: `Bearer ${secret}` } })
      ).status(),
    ).toBe(200);
    expect(
      (
        await exec((db) => db<{ status: string }[]>`select status from public.consults where id = ${first}`)
      )[0]?.status,
    ).toBe("active");
    await approve(trx1);
    const moved = await exec(async (db) => {
      const [o] = await db<{ status: string }[]>`select status from public.consults where id = ${first}`;
      const [n] = await db<{ status: string; provider_id: string; fresh: boolean }[]>`
        select status, provider_id, opened_at > now() - interval '5 minutes' as fresh from public.consults where id = ${n1}`;
      return { o: o?.status, n };
    });
    expect(moved).toEqual({ o: "transferred", n: { status: "active", provider_id: sadia, fresh: true } });
    const rows = await ledger([first, n1]);
    expect(sumOf(rows, "charge")).toBe(35_000);
    expect(sumOf(rows, "refund")).toBe(0);
    expect(sumOf(rows, "vet_payable", sadia) + sumOf(rows, "commission", sadia)).toBe(35_000);

    // 2. The first vet replies before the difference is approved: nothing moves, the ৳50 goes back.
    const second = await paidChat(30_000, 16);
    const trx2 = `E2E${Date.now()}B`;
    const n2 = await switchToSadia(second, trx2);
    await exec((db) => db`update public.consults set first_reply_at = now() where id = ${second}`);
    await approve(trx2);
    const kept = await exec(async (db) => {
      const [o] = await db<{ status: string }[]>`select status from public.consults where id = ${second}`;
      const [n] = await db<{ status: string }[]>`select status from public.consults where id = ${n2}`;
      const [p] = await db<{ status: string; note: string }[]>`
        select status, note from public.payments where ref_id = ${n2} and purpose = 'consult'`;
      return { o: o?.status, n: n?.status, p };
    });
    expect(kept).toEqual({
      o: "active",
      n: "cancelled",
      p: { status: "refund_due", note: "transfer_failed" },
    });
    const rows2 = await ledger([second, n2]);
    expect(sumOf(rows2, "charge")).toBe(30_000);
    expect(sumOf(rows2, "vet_payable")).toBe(27_000);
  });
});
