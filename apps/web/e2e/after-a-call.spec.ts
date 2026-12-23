import { expect, test } from "@playwright/test";
import { base, moveCall, seedBooking, seedCalendar, seedCallNotes, signUp } from "./helpers";

const shots = process.env.SHOTS_DIR;

test("Home ticks off the first steps that are done, and a recorded call moves to past at once", async ({ page }) => {
  test.setTimeout(90_000);
  const company = `After Agency ${Date.now()}`;
  await signUp(page, `after-${Date.now()}@agency.example`, company);

  const steps = page.getByRole("list", { name: "First Steps" });
  await expect(steps.getByText("Done", { exact: true })).toHaveCount(0);
  await expect(page.locator("#main").getByRole("link", { name: "Connect Your Calendar" })).toHaveCount(2);
  await seedCalendar(company);
  await page.goto(`${base()}/app`);
  await expect(steps.getByRole("link", { name: /Connect Your Calendar/ })).toContainText("Done");
  await expect(steps.getByText("Done", { exact: true })).toHaveCount(1);
  // The button moves on to the next step.
  await expect(page.locator("#main").getByRole("link", { name: "Add Your Services", exact: true })).toBeVisible();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `Home at ${width}px`).toBeLessThanOrEqual(0);
    if (shots) await page.screenshot({ path: `${shots}/first-steps-${width}.png` });
  }

  // Half an hour into the call, with no recording finished, it is still coming up and live.
  await seedBooking(company, "call-1");
  await moveCall(company, -30);
  await page.goto(`${base()}/app`);
  await expect(page.getByRole("region", { name: "Coming Up" }).getByRole("link", { name: /Ridge Roofing Co/ })).toBeVisible();
  await page.goto(`${base()}/app/report/bk1`);
  await expect(page.getByRole("link", { name: "Open Live Call" })).toBeVisible();

  // Its recording ends: Home asks for the outcome, and the report opens on After The Call.
  await seedCallNotes(company);
  await page.goto(`${base()}/app`);
  await expect(page.getByRole("region", { name: "Coming Up" })).toContainText("Nothing coming up.");
  await expect(page.getByRole("region", { name: "Outcomes To Log" }).getByRole("link", { name: /Ridge Roofing Co/ })).toContainText("Save Outcome");
  if (shots) await page.screenshot({ path: `${shots}/after-home.png` });
  await page.goto(`${base()}/app/report/bk1`);
  await expect(page.getByRole("tab", { name: "After The Call" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Call Over", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Live Call" })).toHaveCount(0);
  if (shots) await page.screenshot({ path: `${shots}/after-report.png` });
  await page.goto(`${base()}/app/live`);
  await expect(page.getByText("No Calls Live Right Now")).toBeVisible();
});
