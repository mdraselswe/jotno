import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { localStackUp, openConsult, removeTestConsults, signIn } from "./helpers/local";

/**
 * The chat's message box: the emoji grid (mouse, keyboard and touch). Needs
 * the local Supabase stack (sign-in codes come from Mailpit).
 */
const OWNER = "owner@demo.jotno.test";
const VET = "arif@demo.jotno.test";

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.help} ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

const box = (page: Page) => page.getByRole("textbox", { name: "Write a message" });
const grid = (page: Page) => page.getByRole("dialog", { name: "Emoji" });
const emoji = (page: Page, e: string, group = "Faces") =>
  grid(page).getByRole("group", { name: group }).getByRole("button", { name: e, exact: true });

test.describe("chat emoji", () => {
  test.describe.configure({ mode: "serial" });
  test.afterAll(async () => {
    if (await localStackUp()) await removeTestConsults();
  });

  test("pick emoji into the message at the caret and send it", async ({ page }, info) => {
    test.skip(!(await localStackUp()), "local Supabase isn't running");
    test.setTimeout(120_000);
    const touch = info.project.name === "mobile";

    const consultId = await openConsult(OWNER, VET);
    const path = `/en/chat/${consultId}/`;
    await signIn(page, OWNER, path);
    await page.goto(path);
    await page.evaluate(() => localStorage.removeItem("jotno:recent-emoji"));

    await box(page).fill("hello vet");
    // Caret after "hello": the emoji goes there, not at the end.
    await box(page).evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(5, 5));

    const open = page.getByRole("button", { name: "Add an emoji" });
    if (touch) await open.tap();
    else await open.click();
    await expect(grid(page)).toBeVisible();
    // Nothing used yet: no "Recently used" row.
    await expect(grid(page).getByRole("group", { name: "Recently used" })).toHaveCount(0);
    await axe(page);

    // Several in a row without the grid closing.
    if (touch) {
      await emoji(page, "👍", "Hands, hearts and signs").tap();
      await emoji(page, "🐶", "Animals").tap();
    } else {
      await emoji(page, "👍", "Hands, hearts and signs").click();
      await emoji(page, "🐶", "Animals").click();
    }
    await expect(grid(page)).toBeVisible();
    await expect(box(page)).toHaveValue("hello👍🐶 vet");

    await page.keyboard.press("Escape");
    await expect(grid(page)).toBeHidden();
    if (!touch) {
      // Back in the text box with the caret after the last emoji.
      await expect(box(page)).toBeFocused();
      await page.keyboard.type("!");
      await expect(box(page)).toHaveValue("hello👍🐶! vet");
    }

    await page.getByRole("button", { name: "Send", exact: true }).click();
    const log = page.getByRole("log", { name: "Messages" });
    await expect(log.getByText(/hello👍🐶!? vet/)).toBeVisible({ timeout: 20_000 });
    await expect(box(page)).toHaveValue("");

    // The ones just used come first next time.
    if (touch) await open.tap();
    else await open.click();
    const recent = grid(page).getByRole("group", { name: "Recently used" }).getByRole("button");
    await expect(recent).toHaveText(["🐶", "👍"]);
    await page.keyboard.press("Escape");
  });

  test("the grid works from the keyboard alone", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "keyboard run on desktop");
    test.skip(!(await localStackUp()), "local Supabase isn't running");
    test.setTimeout(120_000);

    const consultId = await openConsult(OWNER, VET);
    const path = `/en/chat/${consultId}/`;
    await signIn(page, OWNER, path);
    await page.goto(path);
    await page.evaluate(() => localStorage.removeItem("jotno:recent-emoji"));

    // The emoji button comes right after the text box.
    await box(page).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Add an emoji" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(grid(page)).toBeVisible();

    // One tab stop: arrows move inside the grid, a row is 8 wide.
    await expect(emoji(page, "😊")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(emoji(page, "🙂")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(emoji(page, "😮")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(box(page)).toHaveValue("😮");
    await page.keyboard.press("Escape");
    await expect(box(page)).toBeFocused();
  });
});
