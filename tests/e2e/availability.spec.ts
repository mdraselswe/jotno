import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { localStackUp, openConsult, removeTestConsults, signIn, sql } from "./helpers/local";

/**
 * When a vet shows as online (the switch, duty hours, "busy"), what happens
 * after a chat goes unanswered, the admin's report, and the owner's waiting
 * screen. Needs the local Supabase stack.
 */
const OWNER = "owner@demo.jotno.test";
const VET = "arif@demo.jotno.test";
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

interface VetRow {
  id: string;
  slug: string;
  available_now: boolean;
  available_until: Date | null;
  duty_start: number | null;
  duty_end: number | null;
  busy_until: Date | null;
}

const vetRow = () =>
  exec(async (db) => {
    const [v] = await db<VetRow[]>`
      select p.id, p.slug, p.available_now, p.available_until, p.duty_start, p.duty_end, p.busy_until
      from public.providers p join public.profiles vp on vp.id = p.profile_id where vp.email = ${VET}`;
    if (!v) throw new Error("no demo vet");
    return v;
  });

test.describe("vet availability", () => {
  test.describe.configure({ mode: "serial" });
  let saved: VetRow | null = null;
  test.beforeEach(async ({}, info) => {
    test.skip(info.project.name !== "desktop", "one run is enough");
    test.skip(!(await localStackUp()), "local Supabase isn't running");
    saved ??= await vetRow();
  });
  test.afterAll(async () => {
    if (!(await localStackUp()) || !saved) return;
    const v = saved;
    await exec(async (db) => {
      await db`update public.providers set available_now = ${v.available_now}, available_until = ${v.available_until},
        duty_start = ${v.duty_start}, duty_end = ${v.duty_end}, busy_until = ${v.busy_until} where id = ${v.id}`;
      await db`delete from public.ledger_entries where ref_id in (select id from public.consults where summary like ${"E2E:%"})`;
      await db`delete from public.payments where ref_id in (select id from public.consults where summary like ${"E2E:%"})`;
      await db`delete from public.notifications where kind = 'vet.missed'`;
    });
    await removeTestConsults();
  });

  test("duty hours show the vet online; busy hides them until they're back", async ({ browser }) => {
    test.setTimeout(120_000);
    const v = await vetRow();
    // All-day duty hours, switch off, not busy.
    await exec(
      (db) => db`update public.providers set available_now = false, available_until = null,
        duty_start = 0, duty_end = 0, busy_until = null where id = ${v.id}`,
    );
    const visitor = await browser.newPage();
    await visitor.goto(`/en/vet/${v.slug}/`);
    await expect(visitor.getByText("Online now, replies fast")).toBeVisible();

    const vet = await person(browser, VET, "/en/dashboard/");
    const busy = vet.getByRole("button", { name: "Busy for an hour" });
    await expect(busy).toBeVisible({ timeout: 20_000 });
    await axe(vet);
    // Tapped before the page hydrates, nothing happens: tap until it sticks.
    await expect(async () => {
      await busy.click();
      await expect(vet.getByRole("button", { name: "I'm back" })).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
    await expect.poll(async () => (await vetRow()).busy_until !== null, { timeout: 10_000 }).toBe(true);
    await visitor.reload();
    await expect(visitor.getByText("Not online right now")).toBeVisible();

    await vet.getByRole("button", { name: "I'm back" }).click();
    await expect(vet.getByRole("button", { name: "Busy for an hour" })).toBeVisible({ timeout: 10_000 });
    await expect.poll(async () => (await vetRow()).busy_until, { timeout: 10_000 }).toBeNull();
    await visitor.reload();
    await expect(visitor.getByText("Online now, replies fast")).toBeVisible();
  });

  test("the owner gets help while waiting; an unanswered chat is refunded, shown offline and reported", async ({
    browser,
    request,
  }) => {
    test.setTimeout(150_000);
    const v = await vetRow();
    await exec(
      (
        db,
      ) => db`update public.providers set available_now = true, available_until = now() + interval '3 hours',
        duty_start = null, duty_end = null, busy_until = null where id = ${v.id}`,
    );
    const id = await openConsult(OWNER, VET);

    // Waiting for the first reply: first aid and nearby 24/7 vets.
    const owner = await person(browser, OWNER, `/en/chat/${id}/`);
    const help = owner.getByRole("region", { name: "While you wait" });
    await expect(help).toBeVisible({ timeout: 20_000 });
    await expect(help.getByRole("link").first()).toBeVisible();
    await axe(owner);

    // An hour passes with no reply: the cron refunds it and shows the vet offline.
    await exec(async (db) => {
      await db`update public.consults set opened_at = now() - interval '61 minutes' where id = ${id}`;
      await db`insert into public.payments (user_id, purpose, ref_id, amount, gateway, status, paid_at)
        select owner_id, 'consult', id, 50000, 'manual', 'paid', now() from public.consults where id = ${id}`;
    });
    const secret = cronSecret();
    test.skip(!secret, "no CRON_SECRET in .env.local");
    const res = await request.post("/api/cron/frequent/", { headers: { authorization: `Bearer ${secret}` } });
    expect(res.status()).toBe(200);
    const after = await exec(async (db) => {
      const [c] = await db<{ status: string }[]>`select status from public.consults where id = ${id}`;
      const [p] = await db<{ online: boolean; busy: boolean }[]>`
        select available_now as online, busy_until > now() as busy from public.providers where id = ${v.id}`;
      const told =
        await db`select 1 from public.notifications n join public.providers p on p.profile_id = n.user_id
        where p.id = ${v.id} and n.kind = 'vet.missed'`;
      return { status: c?.status, online: p?.online, busy: p?.busy, told: told.length };
    });
    expect(after).toEqual({ status: "refunded", online: false, busy: true, told: 1 });

    // The admin sees it on the vet's page; nothing is shown to owners.
    const admin = await person(browser, ADMIN, `/en/admin/vets/${v.id}/`);
    await expect(admin.getByRole("heading", { name: /^Unanswered chats \(\d+\)/ })).toBeVisible({
      timeout: 20_000,
    });
    await expect(admin.locator(`a[href*="${id}"]`)).toBeVisible();
    await axe(admin);
  });
});
