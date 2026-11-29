import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import {
  closedConsult,
  localStackUp,
  markConsultPaid,
  removeTestConsults,
  signIn,
  sql,
} from "./helpers/local";

/**
 * Follow-up chats: after a chat ends, the owner books a follow-up with the same
 * vet, and both see the earlier chat (problem, prescription, messages) inside
 * the new one. Needs the local Supabase stack (sign-in codes come from Mailpit).
 */
const OWNER = "owner@demo.jotno.test";
const VET = "arif@demo.jotno.test";
const OTHER_VET = "ayesha@demo.jotno.test";

// Each person signs in once per run: asking for codes again soon after is rate limited.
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

/** Runs statements against the local database. */
async function exec<T>(run: (db: Db) => Promise<T>): Promise<T> {
  const db = sql();
  try {
    return await run(db);
  } finally {
    await db.end();
  }
}

async function vetInfo() {
  const [v] = await exec(
    (db) => db<{ slug: string; fee: number; fu_fee: number | null; fu_days: number }[]>`
      select p.slug, p.consult_fee as fee, p.follow_up_fee as fu_fee, p.follow_up_days as fu_days
      from public.providers p join public.profiles vp on vp.id = p.profile_id where vp.email = ${VET}`,
  );
  if (!v) throw new Error("no demo vet");
  return v;
}

/** The cron secret from .env.local (the server under test reads the same file). */
function cronSecret(): string | null {
  try {
    return /^CRON_SECRET=(.+)$/m.exec(readFileSync(".env.local", "utf8"))?.[1]?.trim() ?? null;
  } catch {
    return null;
  }
}

/** Taka as the English pages show it, digits only (e.g. 500 or 1,200). */
const takaText = (poisha: number) => (poisha / 100).toLocaleString("en-US");

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.help} ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

test.describe("follow-up chats", () => {
  // The same demo people sign in; two code requests for one email at once time out.
  test.describe.configure({ mode: "serial" });
  test.beforeEach(async ({}, info) => {
    test.skip(info.project.name !== "desktop", "one run is enough");
    test.skip(!(await localStackUp()), "local Supabase isn't running");
  });
  test.afterAll(async () => {
    if (!(await localStackUp())) return;
    await exec(
      (db) => db`delete from public.notifications
        where kind in ('consult.followUpDue', 'consult.offerEnds', 'consult.followUpAsked')
          and user_id = (select id from public.profiles where email = ${OWNER})`,
    );
    await removeTestConsults();
  });

  test("the owner books a follow-up and both see the earlier chat", async ({ browser }) => {
    test.setTimeout(120_000);
    const parentId = await closedConsult(OWNER, VET);

    // The ended chat offers a follow-up with the same vet.
    const owner = await person(browser, OWNER, `/en/chat/${parentId}/`);
    const book = owner.getByRole("link", { name: "Book a follow-up chat" });
    await expect(book).toBeVisible({ timeout: 20_000 });
    // The chat refreshes itself once its live channel connects, which can cancel a
    // tap made just then: tap until the booking page opens.
    await expect(async () => {
      if (owner.url().includes("/chat/")) await book.click();
      await expect(owner).toHaveURL(new RegExp(`/consult/\\?followUp=${parentId}$`), { timeout: 5_000 });
    }).toPass({ timeout: 45_000 });
    await expect(owner.getByRole("heading", { name: /^Follow-up of your chat on/ })).toBeVisible();
    await expect(owner.getByText("Last time: E2E diagnosis: mild sprain")).toBeVisible();
    await axe(owner);

    await owner.locator("#sc-summary").fill("E2E: follow-up, she walks better but still limps a little.");
    await owner.getByRole("button", { name: /^Pay / }).click();
    await expect(owner).not.toHaveURL(/\/consult\//, { timeout: 20_000 });

    // The new chat is linked to the earlier one, for the same pet.
    const db = sql();
    let childId: string | undefined;
    try {
      const rows = await db<{ id: string; same_pet: boolean }[]>`
        select c.id, c.patient_id is not distinct from p.patient_id as same_pet
        from public.consults c join public.consults p on p.id = c.follow_up_of
        where c.follow_up_of = ${parentId}`;
      expect(rows).toHaveLength(1);
      expect(rows[0]?.same_pet).toBe(true);
      childId = rows[0]?.id;
    } finally {
      await db.end();
    }
    if (!childId) throw new Error("no follow-up made");
    await markConsultPaid(childId);

    // The vet sees the earlier chat at the top: the problem, the prescription and the messages.
    const vet = await person(browser, VET, `/en/chat/${childId}/`);
    const card = vet.getByRole("region", { name: /^Earlier chat ·/ });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card.getByText("E2E diagnosis: mild sprain")).toBeVisible();
    await expect(card.getByText("Meloxicam 0.5 mg")).toBeVisible();
    const earlier = card.getByText("E2E vet: rest her for a week and watch the swelling.");
    await expect(async () => {
      if (!(await earlier.isVisible()))
        await card.locator("summary", { hasText: "Earlier messages (2)" }).click();
      await expect(earlier).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
    // And their earlier chats with this owner, in the pinned case.
    await vet.getByText("Follow-up of the chat on", { exact: false }).first().waitFor({ state: "attached" });
    await axe(vet);

    // The owner sees the same card in the follow-up, and the badge in their chat list.
    await owner.goto(`/en/chat/${childId}/`);
    await expect(owner.getByRole("region", { name: /^Earlier chat ·/ })).toBeVisible({ timeout: 20_000 });
    await owner.goto("/en/account/consults/");
    await expect(owner.getByText("Follow-up", { exact: true }).first()).toBeVisible();
  });

  test("the vet's lower follow-up price holds for its days, once", async ({ browser }) => {
    test.setTimeout(120_000);
    const vet = await vetInfo();
    test.skip(vet.fee < 40_000, "the demo vet's fee is too low for a ৳200 follow-up");
    const parentId = await closedConsult(OWNER, VET);
    await exec(
      (db) => db`update public.consults set offer_fee = 20000, offer_days = 7 where id = ${parentId}`,
    );

    // The ended chat shows the lower price and the days left.
    const owner = await person(browser, OWNER, `/en/chat/${parentId}/`);
    await expect(owner.getByText(/200 · \d+ days? left/)).toBeVisible({ timeout: 20_000 });

    // Booking it: the lower price, no points.
    const booking = `/en/vet/${vet.slug}/consult/?followUp=${parentId}`;
    await owner.goto(booking);
    await expect(owner.getByText(/^Lower follow-up price until/)).toBeVisible();
    const pay = owner.getByRole("button", { name: /^Pay / });
    await expect(pay).toHaveText(/\b200\b/);
    await axe(owner);
    await owner.locator("#sc-summary").fill("E2E: follow-up at the lower price.");
    await pay.click();
    await expect(owner).not.toHaveURL(/\/consult\//, { timeout: 20_000 });

    const rows = await exec(
      (db) => db<
        {
          fee: number;
          commission: number;
          discounted: boolean;
          points_used: number;
          offer_fee: number | null;
        }[]
      >`
        select fee, commission, discounted, points_used, offer_fee from public.consults where follow_up_of = ${parentId}`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ fee: 20_000, discounted: true, points_used: 0, offer_fee: null });
    // Jotno keeps at least ৳20 of it.
    expect(rows[0]?.commission).toBeGreaterThanOrEqual(2_000);

    // Used once: the next follow-up of the same chat is at the full fee.
    await owner.goto(booking);
    await expect(owner.getByRole("heading", { name: /^Follow-up of your chat on/ })).toBeVisible();
    await expect(owner.getByText(/^Lower follow-up price until/)).toHaveCount(0);
    await expect(owner.getByRole("button", { name: /^Pay / })).toHaveText(new RegExp(takaText(vet.fee)));

    // After the vet's days (and the prescription's check-again day) it's the full fee too.
    const oldId = await closedConsult(OWNER, VET);
    await exec(async (db) => {
      await db`update public.consults set offer_fee = 20000, offer_days = 7, closed_at = now() - interval '20 days' where id = ${oldId}`;
      await db`update public.prescriptions set updated_at = now() - interval '20 days' where consult_id = ${oldId}`;
    });
    await owner.goto(`/en/vet/${vet.slug}/consult/?followUp=${oldId}`);
    await expect(owner.getByRole("heading", { name: /^Follow-up of your chat on/ })).toBeVisible();
    await expect(owner.getByText(/^Lower follow-up price until/)).toHaveCount(0);
    await expect(owner.getByRole("button", { name: /^Pay / })).toHaveText(new RegExp(takaText(vet.fee)));
  });

  test("the vet sets a price, asks for a follow-up, and the owner gets reminders", async ({
    browser,
    request,
  }) => {
    test.setTimeout(150_000);
    const info = await vetInfo();

    // The price can't go below Jotno's minimum.
    const vet = await person(browser, VET, "/en/dashboard/profile/");
    // Typed before the form hydrates, the value is lost: type until it sticks.
    await expect(async () => {
      await vet.locator("#vp-fufee").fill("1");
      await vet.getByRole("button", { name: "Save", exact: true }).click();
      await expect(vet.getByText(/^At least /)).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });

    // The public profile shows the vet's follow-up price.
    try {
      await exec(
        (db) =>
          db`update public.providers set follow_up_fee = 20000, follow_up_days = 7 where slug = ${info.slug}`,
      );
      await vet.goto(`/en/vet/${info.slug}/`);
      await expect(vet.getByText(/^Follow-up within 7 days: .*200/)).toBeVisible();
    } finally {
      await exec(
        (
          db,
        ) => db`update public.providers set follow_up_fee = ${info.fu_fee}, follow_up_days = ${info.fu_days}
          where slug = ${info.slug}`,
      );
    }

    // The vet asks the owner to book a follow-up, once.
    const dueId = await closedConsult(OWNER, VET);
    // The prescription's "check again in 7 days" is today.
    await exec(
      (db) =>
        db`update public.prescriptions set updated_at = now() - interval '7 days 12 hours' where consult_id = ${dueId}`,
    );
    await vet.goto(`/en/chat/${dueId}/`);
    const ask = vet.getByRole("button", { name: "Ask for a follow-up" });
    await expect(ask).toBeVisible({ timeout: 20_000 });
    await ask.click();
    await expect(
      vet.getByRole("status").filter({ hasText: "The owner was asked to book a follow-up." }),
    ).toBeVisible({
      timeout: 20_000,
    });
    await expect(vet.getByText("The vet asked for a follow-up chat")).toBeVisible({ timeout: 20_000 });
    await axe(vet);

    // The lower price of this one ends within a day.
    const endsId = await closedConsult(OWNER, VET);
    await exec(async (db) => {
      await db`update public.consults set offer_fee = 20000, offer_days = 3, closed_at = now() - interval '60 hours' where id = ${endsId}`;
      await db`update public.prescriptions set follow_up_days = null where consult_id = ${endsId}`;
    });
    const secret = cronSecret();
    test.skip(!secret, "no CRON_SECRET in .env.local");
    // Twice: each reminder still goes out once.
    for (let i = 0; i < 2; i++) {
      const res = await request.post("/api/cron/frequent/", {
        headers: { authorization: `Bearer ${secret}` },
      });
      expect(res.status()).toBe(200);
    }
    const sent = await exec(
      (db) => db<{ kind: string; consult: string | null; url: string }[]>`
        select kind, data->>'consultId' as consult, data->>'url' as url from public.notifications
        where user_id = (select id from public.profiles where email = ${OWNER})
          and (kind = 'consult.followUpAsked' or data->>'consultId' in (${dueId}, ${endsId}))`,
    );
    expect(sent.map((n) => `${n.kind}:${n.consult ?? ""}`).sort()).toEqual(
      ["consult.followUpAsked:", `consult.followUpDue:${dueId}`, `consult.offerEnds:${endsId}`].sort(),
    );
    for (const n of sent) expect(n.url).toContain("followUp=");
  });

  test("the pet's chats, the vet's follow-ups due, and other vets' prescriptions shared by consent", async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const vet = await vetInfo();
    // An ended chat with another vet, and one with this vet that is due for a check.
    const otherId = await closedConsult(OWNER, OTHER_VET);
    const dueId = await closedConsult(OWNER, VET);
    const [pet] = await exec(async (db) => {
      await db`update public.prescriptions set diagnosis = 'E2E other vet: ear mites' where consult_id = ${otherId}`;
      await db`update public.prescriptions set updated_at = now() - interval '7 days 12 hours' where consult_id = ${dueId}`;
      return db<{ id: string }[]>`select patient_id as id from public.consults where id = ${dueId}`;
    });
    if (!pet?.id) throw new Error("the demo owner has no pet");

    // The vet's chats page lists the follow-up that is due.
    const vetPage = await person(browser, VET, "/en/dashboard/consults/");
    await expect(vetPage.getByRole("heading", { name: "Follow-ups due" })).toBeVisible({ timeout: 20_000 });
    await expect(vetPage.locator(`a[href*="${dueId}"]`).first()).toBeVisible();
    await axe(vetPage);

    // The pet's page lists its chats with both vets and what each found.
    const owner = await person(browser, OWNER, `/en/account/pets/${pet.id}/`);
    await expect(owner.getByRole("heading", { name: "Vet chats" })).toBeVisible({ timeout: 20_000 });
    await expect(owner.getByText("E2E other vet: ear mites")).toBeVisible();
    await expect(owner.getByText("E2E diagnosis: mild sprain").first()).toBeVisible();
    await axe(owner);

    // Booking this vet, the owner may share the other vet's prescription.
    await owner.goto(`/en/vet/${vet.slug}/consult/`);
    const share = owner.getByRole("checkbox", { name: /^Let this vet see this pet's prescriptions/ });
    await expect(async () => {
      await owner.locator("#sc-pet").selectOption(pet.id);
      await expect(share).toBeVisible({ timeout: 2_000 });
      await share.check();
      await expect(share).toBeChecked({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await owner.locator("#sc-summary").fill("E2E: shared booking, her ears itch again.");
    await owner.getByRole("button", { name: /^Pay / }).click();
    await expect(owner).not.toHaveURL(/\/consult\//, { timeout: 20_000 });
    const [booked] = await exec(
      (db) => db<{ id: string; share_history: boolean }[]>`
        select id, share_history from public.consults where summary = 'E2E: shared booking, her ears itch again.'`,
    );
    expect(booked?.share_history).toBe(true);
    if (!booked) throw new Error("no booking");
    await markConsultPaid(booked.id);

    // The vet sees it in the pinned case; without the owner's consent they don't.
    await vetPage.goto(`/en/chat/${booked.id}/`);
    await expect(vetPage.getByText("E2E other vet: ear mites")).toBeAttached({ timeout: 20_000 });
    await expect(vetPage.getByText(/^Other vets' prescriptions \(1\)/)).toBeAttached();
    await exec((db) => db`update public.consults set share_history = false where id = ${booked.id}`);
    await vetPage.reload();
    await expect(vetPage.getByText("E2E: shared booking, her ears itch again.").first()).toBeAttached({
      timeout: 20_000,
    });
    await expect(vetPage.getByText("E2E other vet: ear mites")).toHaveCount(0);

    // A vet who left: the ended chat says so instead of offering a follow-up.
    try {
      await exec(
        (db) => db`update public.providers set status = 'suspended'
          where profile_id = (select id from public.profiles where email = ${OTHER_VET})`,
      );
      await owner.goto(`/en/chat/${otherId}/`);
      await expect(
        owner.getByRole("heading", { name: "This vet isn't taking chats on Jotno now" }),
      ).toBeVisible({
        timeout: 20_000,
      });
      await expect(owner.getByRole("link", { name: "Book a follow-up chat" })).toHaveCount(0);
      await axe(owner);
    } finally {
      await exec(
        (db) => db`update public.providers set status = 'verified'
          where profile_id = (select id from public.profiles where email = ${OTHER_VET})`,
      );
    }
  });
});
