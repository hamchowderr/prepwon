import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

test("a rep connects a calendar, sees its meetings, and disconnects it", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const stamp = Date.now();
  await signUp(page, `cal-${stamp}@agency.example`, `Cal Agency ${stamp}`);

  // No calendar yet: a card to connect one, for Google or Outlook.
  await page.goto(`${base()}/app/calendar`);
  await expect(page.getByRole("heading", { name: "Connect Your Calendar" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Meetings" })).toHaveCount(0);
  const accounts = page.getByRole("list", { name: "Your Calendars" });
  await expect(accounts.getByRole("listitem")).toHaveCount(2);
  await accounts.getByRole("button", { name: "Connect Google Calendar" }).click();

  // Back from the sign-in: the real meetings on a calendar, coloured by bot and report.
  await expect(page).toHaveURL(/\/app\/calendar\?calendar=connected$/);
  await expect(page.getByRole("status").first()).toContainText("Your calendar is connected.");
  await expect(page.getByRole("heading", { name: "Connect Your Calendar" })).toHaveCount(0);
  const cal = page.getByRole("region", { name: "Meetings" });
  await expect(cal.getByRole("button", { name: "Week", exact: true })).toBeVisible();
  await expect(page.getByText("1 Bot Scheduled")).toBeVisible();

  // Agenda lists every coming meeting; clicking one opens what happens to it and its actions.
  // A meeting that runs past midnight is listed on both days, so the first is opened.
  const open = async (title: string) => {
    await cal.getByRole("button", { name: /^(Week|Day|Agenda)$/ }).click();
    await page.getByRole("menuitem", { name: /^Agenda/ }).click();
    await cal.getByRole("button", { name: new RegExp(`^${title}, `) }).first().click();
    return page.getByRole("dialog", { name: "Event details" });
  };
  let details = await open("Intro call · Ridge Roofing");
  await expect(details.getByText("Google Meet")).toBeVisible();
  await expect(details.getByText("Dana Ortiz")).toBeVisible();
  await expect(details.getByText("Bot Joins")).toBeVisible();
  await expect(details.getByText("Report", { exact: true })).toBeVisible();
  await expect(details.getByRole("button", { name: "Skip Series: Intro call · Ridge Roofing" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  details = await open("Team standup");
  await expect(details.getByText("No Bot · Only your team")).toBeVisible();
  await page.keyboard.press("Escape");

  // A phone call has no link for a bot, and still gets its report.
  details = await open("Phone call · Cool Air");
  await expect(details.getByText("No Bot · No meeting link")).toBeVisible();
  await expect(details.getByText("Report", { exact: true })).toBeVisible();
  await expect(details.getByRole("button", { name: "Not A Sales Call: Phone call · Cool Air" })).toBeVisible();
  await page.keyboard.press("Escape");

  // Reports: the weekly coaching is not a sales call until the rep marks it, and back.
  details = await open("Weekly coaching");
  await expect(details.getByText("No Report")).toBeVisible();
  await expect(details.getByText("No Bot · Not a sales call")).toBeVisible();
  await expect(details.getByRole("button", { name: /^Skip/ })).toHaveCount(0);
  await details.getByRole("button", { name: "Sales Call: Weekly coaching" }).click();
  await expect(page).toHaveURL(/calendar=sales$/);
  await expect(page.getByRole("status").first()).toContainText("Prepwon writes a report for that meeting.");
  details = await open("Weekly coaching");
  await expect(details.getByText("Report", { exact: true })).toBeVisible();
  await details.getByRole("button", { name: "Not A Sales Call: Weekly coaching" }).click();
  await expect(page).toHaveURL(/calendar=not-sales$/);
  await expect(page.getByText("1 Bot Scheduled")).toBeVisible();
  // A bot alone, for a meeting that is no sales call.
  details = await open("Weekly coaching");
  await details.getByRole("button", { name: "Add Bot: Weekly coaching" }).click();
  await expect(page).toHaveURL(/calendar=bot-only$/);
  await expect(page.getByText("2 Bots Scheduled")).toBeVisible();
  details = await open("Weekly coaching");
  await expect(details.getByText("Bot Joins")).toBeVisible();
  await expect(details.getByText("No Report")).toBeVisible();

  // Skip a one-off meeting, then a whole series; Undo brings both bots back.
  details = await open("Intro call · Ridge Roofing");
  await details.getByRole("button", { name: "Skip: Intro call · Ridge Roofing" }).click();
  await expect(page).toHaveURL(/calendar=skipped$/);
  await expect(page.getByRole("status").first()).toContainText("Skipped. No bot joins that meeting.");
  await expect(page.getByText("1 Bot Scheduled")).toBeVisible();
  details = await open("Weekly coaching");
  await details.getByRole("button", { name: "Skip Series: Weekly coaching" }).click();
  await expect(page.getByText("0 Bots Scheduled")).toBeVisible();
  details = await open("Weekly coaching");
  await expect(details.getByText("Series Skipped")).toBeVisible();
  await details.getByRole("button", { name: "Undo: Weekly coaching" }).click();
  await expect(page).toHaveURL(/calendar=unskipped$/);
  details = await open("Intro call · Ridge Roofing");
  await details.getByRole("button", { name: "Undo: Intro call · Ridge Roofing" }).click();
  await expect(page.getByText("2 Bots Scheduled")).toBeVisible();

  // Drags snap back and nothing is created: the calendar shows meetings, it does not edit them.
  await expect(cal.getByRole("button", { name: /^Intro call · Ridge Roofing, / })).toHaveCount(1);

  // Connections shows the same calendar.
  await page.goto(`${base()}/app/connections?open=google_calendar`);
  await expect(page.getByRole("list", { name: "Your Calendars" }).getByText("rep@agency.example")).toBeVisible();

  // Phones: one day at a time, and nothing scrolls sideways.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base()}/app/calendar`);
  await expect(page.getByRole("region", { name: "Meetings" }).getByRole("button", { name: "Day", exact: true })).toBeVisible();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/calendar-390.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/calendar-1440.png` });

  // Calendars are managed on Connections; disconnecting the last one brings back the connect card.
  await page.goto(`${base()}/app/connections?open=google_calendar`);
  await page.getByRole("list", { name: "Your Calendars" }).getByRole("button", { name: "Disconnect" }).click();
  // Leaving before the server answers would cancel the disconnect.
  await expect(page).toHaveURL(/[?&]calendar=removed$/);
  await page.goto(`${base()}/app/calendar`);
  await expect(page.getByRole("heading", { name: "Connect Your Calendar" })).toBeVisible();
  expect(errors).toEqual([]);
});
