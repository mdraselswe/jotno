import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { DEFAULT_LOCALE } from "../../src/config/locale.ts";
import { CATALOGUE } from "../../src/i18n/messages/index.ts";
import { localStackUp, sql } from "./helpers/local";

/**
 * The public check behind the QR code on a printed prescription: a real code
 * shows the vet, the date and the medicines (nothing medical beyond them); an
 * unknown code says so plainly. No sign-in, never indexed. Read-only.
 */
const messages = CATALOGUE[DEFAULT_LOCALE];
if (!messages) throw new Error(`No messages for ${DEFAULT_LOCALE}`);

async function noViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

test("an unknown code says no prescription was found", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const code of ["00000000-0000-4000-8000-000000000000", "not-a-code"]) {
    await page.goto(`/rx/${code}/`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages["rx.check.notFound"]);
  }
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await noViolations(page);
});

test("a real code shows the vet and the medicines, not the diagnosis", async ({ page }) => {
  test.skip(!(await localStackUp()), "needs the local Supabase stack with the demo seed");
  const db = sql();
  const [rx] = await db<{ consult_id: string; diagnosis: string; name: string }[]>`
    select p.consult_id, p.diagnosis, p.items->0->>'name' as name
    from public.prescriptions p where jsonb_array_length(p.items) > 0 limit 1`;
  await db.end();
  test.skip(!rx, "no prescription in the seed");
  if (!rx) return;

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/rx/${rx.consult_id}/`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages["rx.check.valid"]);
  await expect(page.getByText(rx.name, { exact: true })).toBeVisible();
  await expect(page.getByText(rx.diagnosis)).toHaveCount(0);
  await noViolations(page);
});
