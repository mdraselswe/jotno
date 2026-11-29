import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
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

async function person(browser: Browser, email: string, path: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signIn(page, email, path);
  await page.goto(path);
  return page;
}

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
    if (await localStackUp()) await removeTestConsults();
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
});
