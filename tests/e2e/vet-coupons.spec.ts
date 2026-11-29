import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { localStackUp, removeTestConsults, signIn, sql } from "./helpers/local";

/**
 * A vet's own code: made on the promote page, used by an owner at booking,
 * paid from the vet's share (Jotno's commission stays on the full fee), and
 * given back when the chat is cancelled or refunded. Needs the local stack.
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

const money = (poisha: number) => `(৳|BDT\\s?)${(poisha / 100).toLocaleString("en-US")}`;

test.describe("vets' own codes", () => {
  test.describe.configure({ mode: "serial" });
  let vet:
    | { id: string; slug: string; fee: number; available_now: boolean; available_until: Date | null }
    | undefined;
  test.beforeEach(async ({}, info) => {
    test.skip(info.project.name !== "desktop", "one run is enough");
    test.skip(!(await localStackUp()), "local Supabase isn't running");
    await exec(async (db) => {
      await db`delete from public.rate_limits where key like ${"consult:%"} or key like ${"coupon%"} or key like ${"switch:%"}`;
      if (!vet)
        [vet] = await db<NonNullable<typeof vet>[]>`
          select p.id, p.slug, p.consult_fee as fee, p.available_now, p.available_until from public.providers p
          join public.profiles vp on vp.id = p.profile_id where vp.email = ${VET}`;
    });
  });
  test.afterAll(async () => {
    if (!(await localStackUp())) return;
    await exec(async (db) => {
      if (vet)
        await db`update public.providers set available_now = ${vet.available_now}, available_until = ${vet.available_until}
          where id = ${vet.id}`;
      const cs = db`select id from public.consults where summary like ${"E2E:%"}`;
      await db`delete from public.ledger_entries where ref_id in (${cs})`;
      await db`delete from public.payments where ref_id in (${cs}) or moved_to in (${cs})`;
      await db`update public.consults set coupon_id = null where coupon_id in (select id from public.vet_coupons where code like 'E2E%')`;
      await db`delete from public.vet_coupons where code like 'E2E%'`;
    });
    await removeTestConsults();
  });

  test("made by the vet, paid from their share, given back on cancel and refund", async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const secret = cronSecret();
    test.skip(!secret, "no CRON_SECRET in .env.local");
    if (!vet) throw new Error("no demo vet");
    const fee = vet.fee;
    const code = `E2E${String(Date.now()).slice(-6)}`;

    // 1. The vet makes a 20% code for two chats.
    const doc = await person(browser, VET, "/en/dashboard/promote/");
    await expect(doc.getByText("Your discount codes", { exact: true })).toBeVisible({ timeout: 20_000 });
    await doc.getByLabel("Code", { exact: true }).fill(code);
    await doc.getByLabel("Percent off", { exact: true }).fill("20");
    await doc.getByLabel("Chats it can pay for").fill("2");
    await axe(doc);
    await doc.getByRole("button", { name: "Make the code" }).click();
    await expect(doc.getByText("Code made. Share it with owners.")).toBeVisible({ timeout: 15_000 });
    await expect(doc.locator("li", { hasText: code })).toContainText("Live");

    const coupon = await exec(async (db) => {
      const [c] = await db<{ id: string; value: number; uses: number }[]>`
        select id, value, uses from public.vet_coupons where code = ${code} and provider_id = ${vet?.id ?? ""}`;
      return c;
    });
    expect(coupon).toMatchObject({ value: 2_000, uses: 0 });
    const uses = () =>
      exec(
        async (db) =>
          (await db<{ uses: number }[]>`select uses from public.vet_coupons where code = ${code}`)[0]?.uses,
      );

    // 2. The owner books with it: 20% off, the pay button shows the lower price, one use is held.
    const owner = await person(browser, OWNER, `/en/vet/${vet.slug}/consult/`);
    async function book(summary: string): Promise<string> {
      await owner.goto(`/en/vet/${vet?.slug ?? ""}/consult/`);
      await owner.locator("#sc-summary").fill(summary);
      await owner.locator("#sc-coupon").fill(code.toLowerCase());
      await owner.getByRole("button", { name: "Apply" }).click();
      await expect(owner.getByRole("status").filter({ hasText: code })).toContainText(/off: you pay/, {
        timeout: 15_000,
      });
      const pay = owner.getByRole("button", { name: /^Pay / });
      await expect(pay).toHaveText(new RegExp(money(fee - fee / 5)));
      await pay.click();
      await expect(owner).not.toHaveURL(/\/consult\//, { timeout: 20_000 });
      return exec(async (db) => {
        const [c] = await db<{ id: string }[]>`select id from public.consults where summary = ${summary}`;
        if (!c) throw new Error("no chat booked");
        return c.id;
      });
    }
    const first = await book("E2E: coupon chat, my cat sneezes a lot.");
    await axe(owner);
    const booked = await exec(async (db) => {
      const [c] = await db<
        { discount: number; coupon_id: string; commission: number; points_used: number }[]
      >`
        select discount, coupon_id, commission, points_used from public.consults where id = ${first}`;
      const [p] = await db<{ amount: number }[]>`
        select amount from public.payments where ref_id = ${first} and purpose = 'consult'`;
      return { c, p };
    });
    expect(booked.c).toMatchObject({ discount: fee / 5, coupon_id: coupon?.id, points_used: 0 });
    expect(booked.p?.amount).toBe(fee - fee / 5);
    expect(await uses()).toBe(1);

    // 3. Paid: Jotno's commission is on the full fee; the vet's share pays the discount.
    const trx = `E2E${Date.now()}C`;
    await exec(
      (
        db,
      ) => db`update public.payments set status = 'review', gateway_tx_id = ${`bkash:${trx}`}, payer_phone = '01700000000',
        submitted_at = now() where ref_id = ${first} and purpose = 'consult'`,
    );
    const admin = await person(browser, ADMIN, "/en/admin/payments/");
    const queued = admin.locator("main li").filter({ hasText: trx });
    // The queue may not show it on the first load: read the page again until it does.
    await expect(async () => {
      await admin.goto("/en/admin/payments/");
      await expect(queued).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    await queued.getByRole("button", { name: "Found it, approve" }).click();
    await expect(admin.getByText("Saved")).toBeVisible({ timeout: 15_000 });
    const rows = await exec(
      (db) => db<{ kind: string; total: number }[]>`
        select kind::text, sum(amount)::int as total from public.ledger_entries where ref_id = ${first} group by kind`,
    );
    const total = (kind: string) => rows.find((r) => r.kind === kind)?.total ?? 0;
    const commission = booked.c?.commission ?? 0;
    expect(total("charge")).toBe(fee - fee / 5);
    expect(total("commission")).toBe(commission);
    expect(total("vet_payable")).toBe(fee - fee / 5 - commission);

    // 4. A second chat uses the last one; left unpaid, it's cancelled and the use comes back.
    const second = await book("E2E: coupon chat two, my dog scratches.");
    expect(await uses()).toBe(2);
    await exec(
      (db) =>
        db`update public.payments set created_at = now() - interval '2 days' where ref_id = ${second} and status = 'pending'`,
    );
    expect(
      (
        await request.post("/api/cron/frequent/", { headers: { authorization: `Bearer ${secret}` } })
      ).status(),
    ).toBe(200);
    expect(
      (
        await exec((db) => db<{ status: string }[]>`select status from public.consults where id = ${second}`)
      )[0]?.status,
    ).toBe("cancelled");
    expect(await uses()).toBe(1);

    // 5. No reply: the owner takes the money back (what they paid), and the use comes back.
    await exec(
      (db) => db`update public.consults set opened_at = now() - interval '16 minutes' where id = ${first}`,
    );
    await owner.goto(`/en/chat/${first}/`);
    const panel = owner.getByRole("region", { name: "No reply yet" });
    await expect(panel).toBeVisible({ timeout: 20_000 });
    await panel.getByRole("button", { name: "Take my money back" }).click();
    await owner.getByRole("dialog").getByRole("button", { name: "Take my money back" }).click();
    await expect(owner.getByText("This chat closed with a full refund.")).toBeVisible({ timeout: 15_000 });
    const back = await exec(async (db) => {
      const [p] = await db<{ status: string; amount: number }[]>`
        select status, amount from public.payments where ref_id = ${first} and purpose = 'consult'`;
      const [l] = await db<{ net: number }[]>`
        select coalesce(sum(amount) filter (where kind = 'vet_payable'), 0)::int as net from public.ledger_entries where ref_id = ${first}`;
      return { p, net: l?.net };
    });
    expect(back).toEqual({ p: { status: "refund_due", amount: fee - fee / 5 }, net: 0 });
    expect(await uses()).toBe(0);

    // 6. A stopped code doesn't work.
    await doc.goto("/en/dashboard/promote/");
    await doc.getByRole("button", { name: `Stop ${code}` }).click();
    await expect(doc.locator("li", { hasText: code })).toContainText("Stopped", { timeout: 15_000 });
    await owner.goto(`/en/vet/${vet.slug}/consult/`);
    await owner.locator("#sc-coupon").fill(code);
    await owner.getByRole("button", { name: "Apply" }).click();
    await expect(
      owner.getByRole("alert").filter({ hasText: "That code doesn't work for this vet." }),
    ).toBeVisible({
      timeout: 15_000,
    });
  });
});
