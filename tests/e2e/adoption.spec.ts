import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { localStackUp, signIn, sql } from "./helpers/local";

/**
 * Free adoption posts against the demo seed: the public board, the sign-in
 * gate on contact numbers, posting with the owner's pledge (money words are
 * refused), seeing the number with the adopter's pledge, reporting, and
 * marking the pet as adopted.
 */
// Each project signs in its own people (no other test uses these accounts).
const PEOPLE: Record<string, { owner: string; adopter: string }> = {
  desktop: { owner: "imran@demo.jotno.test", adopter: "rumana@demo.jotno.test" },
  mobile: { owner: "sumon@demo.jotno.test", adopter: "farzana@demo.jotno.test" },
};
const people = (project: string) =>
  PEOPLE[project] ?? { owner: "imran@demo.jotno.test", adopter: "rumana@demo.jotno.test" };
const petName = (project: string) => `E2E Mini ${project}`;
const PHONE = "01712345678";
// A tiny PNG for the photo field.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function cleanUp(project: string) {
  const { owner, adopter } = people(project);
  const db = sql();
  try {
    const posts = await db<{ id: string }[]>`
      select id from public.adoption_posts where name = ${petName(project)}`;
    const ids = posts.map((p) => p.id);
    if (ids.length > 0) {
      await db`delete from public.reports where entity = 'adoption' and entity_id in ${db(ids)}`;
      await db`delete from public.adoption_posts where id in ${db(ids)}`;
    }
    const users = await db<{ id: string }[]>`
      select id from public.profiles where email in ${db([owner, adopter])}`;
    const userIds = users.map((u) => u.id);
    if (userIds.length > 0) {
      await db`delete from public.notifications where kind like 'adoption.%' and user_id in ${db(userIds)}`;
      const keys = userIds.flatMap((id) => [
        `adopt:post:${id}`,
        `adopt:edit:${id}`,
        `adopt:contact:${id}`,
        `report:${id}`,
      ]);
      await db`delete from public.rate_limits where key in ${db(keys)}`;
    }
  } finally {
    await db.end();
  }
}

/** Clicks until the dialog opens (a tap before hydration is lost). */
async function openDialog(page: Page, button: string) {
  await expect(async () => {
    await page.getByRole("button", { name: button, exact: true }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
}

test.describe("adoption, signed out", () => {
  test("the board is public, notes are shown, and the number needs sign-in", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/en/adopt/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // The highlighted notes: always free, Jotno is only a notice board.
    await expect(page.getByText(/always free/i).first()).toBeVisible();
    await expect(page.getByText(/not responsible/i).first()).toBeVisible();
    // Demo posts are listed; ended ones are not.
    await expect(page.locator("main a[href*='/adopt/']").filter({ hasText: "Mishti" }).first()).toBeVisible();
    await expect(page.locator("main").getByText("Kalo")).toHaveCount(0);

    // The species filter keeps only rabbits.
    await page.locator("main a[href$='species=rabbit']").first().click();
    await expect(page).toHaveURL(/species=rabbit/);
    await expect(
      page.locator("main a[href*='/adopt/']").filter({ hasText: "Tuntuni" }).first(),
    ).toBeVisible();
    await expect(page.locator("main a[href*='/adopt/']").filter({ hasText: "Mishti" })).toHaveCount(0);

    await page.goto("/en/adopt/");
    await page.locator("main a[href*='/adopt/']").filter({ hasText: "Mishti" }).first().click();
    await expect(page).toHaveURL(/\/en\/adopt\/[0-9a-f-]{36}\/$/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { level: 1, name: /Mishti/ })).toBeVisible();
    // No number in the page, only a sign-in link that comes back here.
    expect(await page.content()).not.toContain("01700000011");
    await expect(page.locator("main a[href*='/login/?next=']").first()).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  test("an ended post says so and shows no contact", async ({ page }) => {
    const db = sql();
    let id: string | undefined;
    try {
      const rows = await db<
        { id: string }[]
      >`select id from public.adoption_posts where name = 'Kalo' and is_demo`;
      id = rows[0]?.id;
    } finally {
      await db.end();
    }
    test.skip(!id, "demo seed without adoption posts");
    await page.goto(`/en/adopt/${id}/`);
    await expect(page.getByText("Found a home").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "I'm interested, show contact" })).toHaveCount(0);
    await expect(page.locator("meta[name='robots']")).toHaveAttribute("content", /noindex/);
  });

  test("my adoption posts need sign-in", async ({ page }) => {
    for (const path of ["/account/adoption/", "/account/adoption/new/"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\/\?next=/);
    }
  });
});

test.describe("adoption, signed in", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    test.skip(!(await localStackUp()), "local Supabase stack is not running");
  });
  test.beforeEach(async ({}, info) => cleanUp(info.project.name));
  test.afterAll(async ({}, info) => cleanUp(info.project.name));

  test("post with the pledge → adopter sees the number → report → found a home", async ({
    browser,
  }, info) => {
    test.setTimeout(150_000);
    const { owner, adopter } = people(info.project.name);
    const name = petName(info.project.name);

    // The owner posts.
    const ownerContext = await browser.newContext({ ...info.project.use });
    const ownerPage = await ownerContext.newPage();
    await signIn(ownerPage, owner, "/en/account/adoption/new/");
    await expect(ownerPage).toHaveURL(/\/en\/account\/adoption\/new\/$/);
    await expect(ownerPage.getByText(/not responsible/i).first()).toBeVisible();

    const form = ownerPage.locator("main form");
    await expect(async () => {
      await form.getByRole("button", { name: "Cat", exact: true }).click();
      await expect(form.getByRole("button", { name: "Cat", exact: true })).toHaveAttribute(
        "aria-pressed",
        "true",
        {
          timeout: 1_000,
        },
      );
    }).toPass({ timeout: 15_000 });
    await form.getByLabel("Name", { exact: true }).fill(name);
    await form
      .locator("input[type='file']")
      .setInputFiles({ name: "cat.png", mimeType: "image/png", buffer: PNG });
    await expect(form.locator("ul img").first()).toBeVisible({ timeout: 20_000 });

    // Money words are refused while typing, and again on submit.
    const about = form.getByLabel("About the pet");
    await about.fill("Very calm and friendly kitten, 500 taka for the food I bought her.");
    await expect(form.getByText(/Adoption on Jotno is free/).first()).toBeVisible();
    await about.fill("Very calm and friendly kitten. Uses the litter box and loves to play with string.");
    await expect(form.getByText(/Adoption on Jotno is free/)).toHaveCount(0);

    await form.getByLabel("District").selectOption({ label: "Dhaka" });
    await form.getByLabel("Mobile number").fill(PHONE);
    // No pledge, no post.
    await form.getByRole("button", { name: "Post for free" }).click();
    await expect(form.getByText("Please accept the pledge.").first()).toBeVisible();
    await form.getByRole("checkbox", { name: /I am giving it for free/ }).check();
    await form.getByRole("button", { name: "Post for free" }).click();
    await expect(ownerPage).toHaveURL(/\/en\/adopt\/[0-9a-f-]{36}\/$/, { timeout: 20_000 });
    await expect(ownerPage.getByRole("heading", { level: 1, name: new RegExp(name) })).toBeVisible();
    await expect(ownerPage.getByText(/This is your post/)).toBeVisible();
    const postUrl = ownerPage.url();

    const db = sql();
    try {
      const rows = await db<{ pledged_at: Date | null; rules_version: string; contact_phone: string }[]>`
        select pledged_at, rules_version, contact_phone from public.adoption_posts where name = ${name}`;
      expect(rows[0]?.pledged_at).toBeTruthy();
      expect(rows[0]?.rules_version).toBeTruthy();
      expect(rows[0]?.contact_phone).toBe(PHONE);
    } finally {
      await db.end();
    }

    // The adopter sees the number only after accepting their pledge.
    const adopterContext = await browser.newContext({ ...info.project.use });
    const adopterPage = await adopterContext.newPage();
    await signIn(adopterPage, adopter, new URL(postUrl).pathname);
    await expect(adopterPage.getByText(PHONE)).toHaveCount(0);
    await openDialog(adopterPage, "I'm interested, show contact");
    const dialog = adopterPage.getByRole("dialog");
    await dialog.getByRole("button", { name: "Show the number" }).click();
    await expect(dialog.getByText("Please accept the adopter's pledge.")).toBeVisible();
    await dialog.getByRole("checkbox", { name: /I am adopting out of love/ }).check();
    await dialog.getByRole("button", { name: "Show the number" }).click();
    await expect(adopterPage.getByText(PHONE).first()).toBeVisible({ timeout: 15_000 });
    await expect(adopterPage.locator(`a[href='tel:+88${PHONE}']`)).toBeVisible();

    const db2 = sql();
    try {
      const interests = await db2<{ n: number; c: number }[]>`
        select count(i.*)::int as n, max(p.interest_count) as c from public.adoption_interests i
        join public.adoption_posts p on p.id = i.post_id where p.name = ${name}`;
      expect(interests[0]?.n).toBe(1);
      expect(interests[0]?.c).toBe(1);
      const notes = await db2<{ n: number }[]>`
        select count(*)::int as n from public.notifications n join public.profiles p on p.id = n.user_id
        where p.email = ${owner} and n.kind = 'adoption.interest'`;
      expect(notes[0]?.n).toBeGreaterThanOrEqual(1);
      // As if two other people had reported it already.
      await db2`update public.adoption_posts set report_count = 2 where name = ${name}`;
    } finally {
      await db2.end();
    }

    // The third report takes the post down until an admin looks.
    await openDialog(adopterPage, "Report");
    await adopterPage.getByRole("dialog").getByText("Wrong or fake information").click();
    await adopterPage.getByRole("dialog").getByRole("button", { name: "Send report" }).click();
    await expect(adopterPage.getByText("Thanks. We'll take a look.").first()).toBeVisible({
      timeout: 15_000,
    });
    const db3 = sql();
    try {
      const hidden = await db3<{ status: string; reports: number; admins: number }[]>`
        select p.status,
          (select count(*)::int from public.reports r where r.entity = 'adoption' and r.entity_id = p.id) as reports,
          (select count(*)::int from public.notifications n where n.kind = 'adoption.autoHidden'
            and n.created_at > now() - interval '5 minutes') as admins
        from public.adoption_posts p where p.name = ${name}`;
      expect(hidden[0]?.status).toBe("hidden");
      expect(hidden[0]?.reports).toBe(1);
      expect(hidden[0]?.admins).toBeGreaterThanOrEqual(1);
    } finally {
      await db3.end();
    }
    // Gone for everyone but the owner (and admins).
    // (The status is 200: the not-found view streams into the page shell.)
    await adopterPage.goto(postUrl);
    await expect(adopterPage.getByRole("heading", { level: 1, name: new RegExp(name) })).toHaveCount(0);
    await expect(adopterPage.getByRole("button", { name: "I'm interested, show contact" })).toHaveCount(0);
    await ownerPage.goto("/en/account/adoption/");
    await expect(
      ownerPage.locator("main li").filter({ hasText: name }).getByText("Taken down").first(),
    ).toBeVisible();

    // An admin finds it fine (what dismissing the report does), and it is back up.
    const db4 = sql();
    try {
      await db4`
        update public.adoption_posts set status = 'available', ended_at = null, report_count = 0
        where name = ${name}`;
    } finally {
      await db4.end();
    }

    // The owner marks the pet as adopted; the post stops showing a number.
    await ownerPage.goto("/en/account/adoption/");
    const row = ownerPage.locator("main li, main article").filter({ hasText: name }).first();
    await expect(row).toBeVisible();
    await expect(async () => {
      await row.getByRole("button", { name: "Found a home" }).click();
      await expect(ownerPage.getByRole("dialog")).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await ownerPage.getByRole("dialog").getByRole("button", { name: "Found a home" }).click();
    await expect(ownerPage.getByText("Updated").first()).toBeVisible({ timeout: 15_000 });

    await adopterPage.goto(postUrl);
    await expect(adopterPage.getByText("Found a home").first()).toBeVisible();
    await expect(adopterPage.getByRole("button", { name: "I'm interested, show contact" })).toHaveCount(0);

    await ownerContext.close();
    await adopterContext.close();
  });
});
