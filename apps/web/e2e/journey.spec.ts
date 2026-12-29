import { expect, type Page, test } from "@playwright/test";
import { CALL_ID } from "./api-stub";
import { base, moveCall, seedBooking, signUp } from "./helpers";

/** Every page of the app a signed-in rep can open from the sidebar or the user menu. */
const PAGES = [
  "/app",
  "/app/calls",
  "/app/report",
  "/app/report/bk1",
  "/app/deals",
  "/app/first-clients",
  "/app/calendar",
  "/app/playbooks",
  "/app/connections",
  "/app/live",
  "/app/settings",
];

/** The page's main area has no sample content and no error screen. */
async function real(page: Page, path: string) {
  const main = page.locator("#main");
  await expect(main.getByText("Sample", { exact: true }), `${path} shows a sample`).toHaveCount(0);
  await expect(main.getByText(/Something Went Wrong|Application error/i), `${path} crashed`).toHaveCount(0);
}

test("a new agency signs up, gets a booking, runs the call and logs the deal", async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
  const stamp = Date.now();
  const company = `Journey Agency ${stamp}`;

  // Sign up and set up the company: Home shows first steps.
  await signUp(page, `journey-${stamp}@agency.example`, company);
  await expect(page.getByRole("heading", { name: "Get Your First Report" })).toBeVisible();

  // Connect a calendar.
  await page.goto(`${base()}/app/calendar`);
  await page.getByRole("list", { name: "Your Calendars" }).getByRole("button", { name: "Connect Google Calendar" }).click();
  await expect(page).toHaveURL(/\/app\/calendar\?calendar=connected$/);
  await expect(page.getByRole("region", { name: "Meetings" })).toBeVisible();

  // A prospect books: Home, Calls and Reports show the call, its report ready.
  await seedBooking(company, CALL_ID);
  await page.goto(`${base()}/app`);
  await expect(page.locator("h1").first()).toHaveText("This Week");
  await expect(page.getByRole("region", { name: "Coming Up" }).getByRole("link", { name: /Ridge Roofing Co/ })).toContainText("Report Ready");
  await real(page, "/app");
  await page.goto(`${base()}/app/calls`);
  await page.locator("#main").getByRole("link", { name: /Ridge Roofing Co/ }).click();
  await page.waitForURL(`${base()}/app/report/bk1`);
  await expect(page.getByRole("heading", { name: "Questions To Ask" })).toBeVisible();
  await real(page, "/app/report/bk1");

  // The call starts: Live Calls lists it and its room opens.
  await moveCall(company, -5);
  await page.goto(`${base()}/app/live`);
  await expect(page.locator("h1").first()).toHaveText("Live Calls");
  await page.locator("#main").getByRole("link", { name: /Ridge Roofing Co/ }).click();
  await page.waitForURL(`${base()}/app/live/${CALL_ID}`);
  await expect(page.getByTestId("stream-status")).toHaveText("Live");

  // After the call: log the outcome, and the deal shows on Deals.
  await moveCall(company, -3 * 60);
  await page.goto(`${base()}/app/report/bk1`);
  const form = page.getByRole("form", { name: "Call Outcome" });
  await page.getByRole("button", { name: "Record The Outcome" }).click();
  await page.getByRole("form", { name: "Call Outcome" }).getByText("Won", { exact: true }).click();
  await form.getByLabel("What Closed It").fill("They saw the missed calls during jobs.");
  await form.getByLabel("Deal Value").fill("$4,500");
  await form.getByRole("button", { name: "Save Outcome" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved. It shows on the Deals screen." })).toBeVisible();
  await page.goto(`${base()}/app/deals`);
  await expect(page.getByText("They saw the missed calls during jobs.")).toBeVisible();
  await page.goto(`${base()}/app`);
  await expect(page.getByRole("link", { name: /Won This Month/ })).toContainText("$4,500");
  await expect(page.getByRole("region", { name: "Coming Up" })).toContainText("Nothing coming up.");

  // Every page: real data only, no crash, and nothing scrolls sideways on a phone.
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const path of PAGES) {
      expect((await page.goto(base() + path))?.status(), path).toBe(200);
      await real(page, path);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, `${path} at ${width}px`).toBeLessThanOrEqual(0);
      if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/journey-${path.split("/").slice(2).join("-") || "home"}-${width}.png`, fullPage: true });
    }
  }
  expect(errors).toEqual([]);
});
