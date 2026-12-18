import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

test("a rep connects a calendar, sees its meetings, and disconnects it", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const stamp = Date.now();
  await signUp(page, `cal-${stamp}@agency.example`, `Cal Agency ${stamp}`);

  // No calendar yet: the sample agenda, and Google can be connected while Outlook is not set up here.
  await page.goto(`${base()}/app/calendar`);
  await expect(page.getByText("Sample agenda.")).toBeVisible();
  const accounts = page.getByRole("list", { name: "Your Calendars" });
  await expect(accounts.getByRole("button", { name: "Coming Next" })).toHaveCount(1);
  await accounts.getByRole("button", { name: "Connect Google Calendar" }).click();

  // Back from the sign-in: connected, and the real meetings replace the sample.
  await expect(page).toHaveURL(/\/app\/calendar\?calendar=connected$/);
  await expect(page.getByRole("status")).toContainText("Your calendar is connected.");
  await expect(accounts.getByText("rep@agency.example")).toBeVisible();
  await expect(page.getByText("Sample agenda.")).toHaveCount(0);
  const coming = page.getByRole("region", { name: "Coming Up" });
  await expect(coming.getByText("Intro call · Ridge Roofing")).toBeVisible();
  await expect(coming.getByText("Bot Joins")).toHaveCount(2);
  await expect(coming.getByText("No Bot · Only your team")).toBeVisible();
  await expect(coming.getByText("2 bots scheduled")).toBeVisible();

  // Reports: the one-off intro call is a sales call; the weekly coaching is not. The rep can mark either way.
  await expect(coming.getByText("No Report")).toHaveCount(1);
  await coming.getByRole("button", { name: "Sales Call: Weekly coaching" }).click();
  await expect(page).toHaveURL(/calendar=sales$/);
  await expect(page.getByRole("status")).toContainText("Prepwon writes a report for that meeting.");
  await expect(coming.getByText("No Report")).toHaveCount(0);
  await coming.getByRole("button", { name: "Not A Sales Call: Weekly coaching" }).click();
  await expect(page).toHaveURL(/calendar=not-sales$/);
  await expect(coming.getByText("No Report")).toHaveCount(1);

  // Skip a one-off meeting; only a meeting in a series offers Skip Series.
  await expect(coming.getByRole("button", { name: "Skip Series: Intro call · Ridge Roofing" })).toHaveCount(0);
  await coming.getByRole("button", { name: "Skip: Intro call · Ridge Roofing" }).click();
  await expect(page).toHaveURL(/calendar=skipped$/);
  await expect(page.getByRole("status")).toContainText("Skipped. No bot joins that meeting.");
  await expect(coming.getByText("1 bot scheduled")).toBeVisible();
  await coming.getByRole("button", { name: "Skip Series: Weekly coaching" }).click();
  await expect(coming.getByText("Series Skipped")).toBeVisible();
  await expect(coming.getByText("0 bots scheduled")).toBeVisible();
  // Undo brings both bots back.
  await coming.getByRole("button", { name: "Undo: Weekly coaching" }).click();
  await expect(page).toHaveURL(/calendar=unskipped$/);
  await coming.getByRole("button", { name: "Undo: Intro call · Ridge Roofing" }).click();
  await expect(coming.getByText("2 bots scheduled")).toBeVisible();

  // Connections shows the same calendar.
  await page.goto(`${base()}/app/connections`);
  await expect(page.getByRole("list", { name: "Your Calendars" }).getByText("rep@agency.example")).toBeVisible();

  // Phones: nothing scrolls sideways.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base()}/app/calendar`);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/calendar-390.png`, fullPage: true });

  await page.getByRole("list", { name: "Your Calendars" }).getByRole("button", { name: "Disconnect" }).click();
  await expect(page).toHaveURL(/calendar=removed$/);
  await expect(page.getByText("Sample agenda.")).toBeVisible();
  expect(errors).toEqual([]);
});
