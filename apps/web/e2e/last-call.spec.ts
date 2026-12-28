import { expect, test } from "@playwright/test";
import { base, seedCallNotes, seedPastCall, seedSecondCall, signUp } from "./helpers";

test("a second call's report has the last call and asks nothing already answered", async ({ page }) => {
  test.setTimeout(90_000);
  const company = `Again Agency ${Date.now()}`;
  await signUp(page, `again-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await seedCallNotes(company);
  await seedSecondCall(company);

  await page.goto(`${base()}/app/report/bk2`);
  await page.getByRole("button", { name: /^Last Call/ }).click();
  const last = page.getByRole("dialog", { name: "Last Call" });
  await expect(last).toContainText("We send a plan with prices.");
  await expect(last).toContainText("How many calls a week come in after hours?");
  await expect(last).toContainText("Your page was opened 2 times.");
  await expect(last).toContainText("It goes to voicemail, and nobody calls back until night");
  await expect(last.getByText("720", { exact: true })).toBeVisible();
  await expect(last.getByText("$6,000", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(last).toHaveCount(0);

  await expect(page.getByText("If fifty more jobs came in, could you do them?")).toBeVisible();
  await expect(page.getByText("What happens to a call while you are on a roof?")).toHaveCount(0);

  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}px`).toBeLessThanOrEqual(0);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/last-call-${width}.png`, fullPage: true });
  }

  const numbers = page.getByRole("list", { name: "Numbers To Ask For" });
  await numbers.getByRole("button", { name: "Conversion" }).click();
  await expect(numbers.getByText("Out of ten enquiries, how many become customers?")).toBeVisible();
  await expect(page.getByText("About how many enquiries do you get in a month?")).toHaveCount(0);

  // The first call has none before it.
  await page.getByRole("button", { name: /^Last Call/ }).click();
  await last.getByRole("link").click();
  await page.waitForURL(/\/app\/report\/bk1/);
  await expect(page.getByRole("button", { name: /^Last Call/ })).toHaveCount(0);
});
