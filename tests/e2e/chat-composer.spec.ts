import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { localStackUp, openConsult, removeTestConsults, signIn, sql } from "./helpers/local";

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

// Chrome's fake microphone plays a beep, so a real recording is made and uploaded
// (launch options apply to the whole file; the emoji tests don't mind).
test.use({
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
});

test.describe("chat voice messages", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ permissions: ["microphone"] });
  test.skip(({ browserName }) => browserName !== "chromium", "fake media devices are Chromium-only");
  test.afterAll(async () => {
    if (await localStackUp()) await removeTestConsults();
  });

  test("record, listen back, send; the vet plays it", async ({ browser }, info) => {
    test.skip(info.project.name !== "desktop", "one run is enough");
    test.skip(!(await localStackUp()), "local Supabase isn't running");
    test.setTimeout(180_000);

    const consultId = await openConsult(OWNER, VET);
    const path = `/en/chat/${consultId}/`;
    const ownerCtx = await browser.newContext({ permissions: ["microphone"] });
    const page = await ownerCtx.newPage();
    await signIn(page, OWNER, path);
    await page.goto(path);

    // The mic shows only while nothing is typed; typing brings Send back.
    const mic = page.getByRole("button", { name: "Record a voice message" });
    await expect(mic).toBeVisible();
    await box(page).fill("hi");
    await expect(mic).toBeHidden();
    await expect(page.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
    await box(page).fill("");
    await expect(mic).toBeVisible();

    await mic.click();
    await expect(page.getByRole("status").filter({ hasText: "Recording…" })).toBeVisible();
    await axe(page);
    await page.waitForTimeout(2_500);
    await page.getByRole("button", { name: "Stop and listen" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Voice message ready" })).toBeVisible();
    // Listen back before sending (a local copy, nothing uploaded yet).
    await expect(page.getByRole("button", { name: /Play the voice message \(0:0[2-4]\)/ })).toBeVisible();

    await page.getByRole("button", { name: "Send the voice message" }).click();
    const log = page.getByRole("log", { name: "Messages" });
    await expect(log.getByRole("button", { name: /Play the voice message/ })).toBeVisible();
    await expect(log.getByText("Sending…")).toBeHidden({ timeout: 30_000 });
    await expect(mic).toBeVisible();

    // Stored in the private bucket with its length; the path is the owner's own.
    const db = sql();
    try {
      const rows = await db<{ audio_path: string; audio_ms: number; body: string | null }[]>`
        select audio_path, audio_ms, body from public.messages where consult_id = ${consultId} and audio_path is not null`;
      expect(rows).toHaveLength(1);
      const row = rows[0];
      expect(row?.audio_path).toMatch(/^chatVoice\/[0-9a-f-]{36}\/[a-z0-9-]+\.(webm|m4a|ogg)$/);
      expect(row?.audio_ms).toBeGreaterThan(1_500);
      expect(row?.audio_ms).toBeLessThan(6_000);
      expect(row?.body).toBeNull();
      const files =
        await db`select 1 from storage.objects where bucket_id = 'private' and name = ${row?.audio_path ?? ""}`;
      expect(files).toHaveLength(1);
    } finally {
      await db.end();
    }

    // The vet hears it: a signed URL is fetched on play and the audio runs.
    const vetCtx = await browser.newContext();
    const vet = await vetCtx.newPage();
    await signIn(vet, VET, path);
    await vet.goto(path);
    const vetLog = vet.getByRole("log", { name: "Messages" });
    await expect(vetLog.getByText("Voice message")).toBeAttached();
    await vetLog.getByRole("button", { name: /Play the voice message/ }).click();
    await expect
      .poll(
        () =>
          vet
            .locator("audio")
            .first()
            .evaluate((el: HTMLAudioElement) => el.currentTime > 0 || el.ended),
        {
          timeout: 20_000,
        },
      )
      .toBe(true);
    await axe(vet);

    // The inbox says what it was.
    await vet.goto("/en/dashboard/consults/");
    await expect(vet.getByText("Voice message").first()).toBeVisible();
    await ownerCtx.close();
    await vetCtx.close();
  });

  test("a tap by mistake and a deleted recording send nothing", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "one run is enough");
    test.skip(!(await localStackUp()), "local Supabase isn't running");
    test.setTimeout(120_000);

    const consultId = await openConsult(OWNER, VET);
    const path = `/en/chat/${consultId}/`;
    await signIn(page, OWNER, path);
    await page.goto(path);
    const mic = page.getByRole("button", { name: "Record a voice message" });

    // Stopped at once: too short, dropped with a hint.
    await mic.click();
    await page.getByRole("button", { name: "Stop and listen" }).click();
    await expect(page.getByText("That was too short.")).toBeVisible();
    await expect(mic).toBeVisible();

    // Deleted mid-recording: back to the text box, nothing sent.
    await mic.click();
    await expect(page.getByRole("status").filter({ hasText: "Recording…" })).toBeVisible();
    await page.waitForTimeout(1_500);
    await page.getByRole("button", { name: "Delete the recording" }).click();
    await expect(box(page)).toBeFocused();

    const db = sql();
    try {
      const rows =
        await db`select 1 from public.messages where consult_id = ${consultId} and audio_path is not null`;
      expect(rows).toHaveLength(0);
    } finally {
      await db.end();
    }
  });
});
