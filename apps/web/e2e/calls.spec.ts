import { expect, test } from "@playwright/test";
import { base, seedCallBots, seedCallFacts, seedCallsList, seedManyCalls, seedTeammateCall, signUp } from "./helpers";

const noSideScroll = () => document.documentElement.scrollWidth <= window.innerWidth;

test("Calls names each call properly, hides cancelled ones, and filters", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const company = `Calls Agency ${Date.now()}`;
  await signUp(page, `calls-${Date.now()}@agency.example`, company);
  await seedCallsList(company);
  await page.goto(`${base()}/app/calls`);

  // Upcoming by default; the cancelled call is not in it; no row is named by an email half.
  const list = page.getByRole("list", { name: "Upcoming calls" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list.getByRole("listitem").nth(0)).toContainText("Dana Ortiz");
  await expect(list.getByRole("listitem").nth(1)).toContainText("acmeplumbing.example");
  await expect(list).not.toContainText(/^john\.smith$/m);
  await expect(page.locator("#main")).not.toContainText("Sam Reyes");

  await page.getByRole("button", { name: /^Past/ }).click();
  await expect(page.getByRole("list", { name: "Past calls" }).getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("list", { name: "Past calls" })).toContainText("Lee Park");

  await page.getByRole("button", { name: /^Cancelled/ }).click();
  await expect(page.getByRole("list", { name: "Cancelled calls" })).toContainText("Sam Reyes");
  await expect(page.getByRole("list", { name: "Cancelled calls" })).toContainText("Meeting Cancelled");

  // Alone, no icons. With a teammate, every call still shows, each with an icon for whose it is.
  await page.getByRole("button", { name: /^Upcoming/ }).click();
  await expect(page.getByRole("group", { name: "Whose Calls" })).toHaveCount(0);
  await expect(list.getByRole("img")).toHaveCount(0);
  await seedTeammateCall(company, "Riley Stone");
  await page.reload();
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list.getByRole("listitem").nth(0).getByRole("img", { name: "Riley Stone's Call" })).toHaveText("RS");
  await expect(list.getByRole("listitem").nth(1).getByRole("img", { name: "Your Call" })).toBeVisible();

  // Search by name or email.
  await page.getByRole("searchbox", { name: "Search Calls" }).fill("dana@");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Search Calls" }).fill("nobody");
  await expect(page.getByText("No call matches. Try another word.")).toBeVisible();
  await page.getByRole("searchbox", { name: "Search Calls" }).fill("");

  for (const width of [360, 390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `calls at ${width}px`).toBe(true);
    // Each call is a square, and nothing in it spills out.
    const cards = await list.getByRole("listitem").evaluateAll((els) =>
      els.map((el) => ({ off: Math.abs(el.clientWidth - el.clientHeight), spills: el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth })),
    );
    for (const card of cards) {
      expect(card.off, `square at ${width}px`).toBeLessThanOrEqual(1);
      expect(card.spills, `fits at ${width}px`).toBe(false);
    }
    const shots = process.env.SHOTS_DIR;
    if (shots && (width === 390 || width === 1440)) await page.screenshot({ path: `${shots}/calls-${width}.png`, fullPage: true });
  }
  await list.getByRole("link").first().click();
  await expect(page).toHaveURL(`${base()}/app/report/cl1`);
  expect(errors).toEqual([]);
});

test("Calls are square cards; one with no bot says Add Bot, and one click adds it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const company = `Bots Agency ${Date.now()}`;
  await signUp(page, `bots-${Date.now()}@agency.example`, company);
  await seedCallsList(company);
  await seedCallBots(company);
  await page.goto(`${base()}/app/calls`);
  const shots = process.env.SHOTS_DIR;
  const list = page.getByRole("list", { name: "Upcoming calls" });
  const first = list.getByRole("listitem").nth(0);
  const second = list.getByRole("listitem").nth(1);
  const popup = page.getByRole("dialog", { name: /^Meeting bot/ });

  // One click adds the bot, without opening the report.
  await expect(first.getByRole("button", { name: /^Add Bot ?: Dana Ortiz$/ })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/bots-before.png`, animations: "disabled" });
  await first.getByRole("button", { name: /^Add Bot/ }).click();
  const on = first.getByRole("button", { name: /^Bot Joins .+ ?: Dana Ortiz$/ });
  await expect(on).toBeVisible();
  await expect(page).toHaveURL(`${base()}/app/calls`);
  await on.click();
  await expect(popup).toContainText("Bot Joins");
  await expect(popup.getByRole("link", { name: "Calendar" })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/bots-scheduled.png`, animations: "disabled" });
  // A click outside closes it.
  await page.getByRole("heading", { name: "Calls", level: 1 }).click();
  await expect(popup).toHaveCount(0);

  // A bot that can't be added says why.
  await second.getByRole("button", { name: /^Retry Bot/ }).click();
  await expect(popup.getByRole("alert")).toContainText("Add one to it on your calendar.");

  // A past call only shows what happened.
  await page.getByRole("button", { name: /^Past/ }).click();
  const past = page.getByRole("list", { name: "Past calls" });
  await expect(past).toContainText("Bot Was Scheduled");
  await expect(past.getByRole("button")).toHaveCount(0);

  await page.getByRole("button", { name: /^Upcoming/ }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await on.click();
  await expect(popup).toBeVisible();
  expect(await page.evaluate(noSideScroll)).toBe(true);
  if (shots) await page.screenshot({ path: `${shots}/bots-390.png`, animations: "disabled" });
  expect(errors).toEqual([]);
});

test("A long list of calls is split into pages", async ({ page }) => {
  const company = `Pages Agency ${Date.now()}`;
  await signUp(page, `pages-${Date.now()}@agency.example`, company);
  await seedCallsList(company);
  await page.goto(`${base()}/app/calls`);
  const pager = page.getByRole("navigation", { name: "Calls Pages" });
  await expect(page.getByRole("list", { name: "Upcoming calls" })).toBeVisible();
  await expect(pager).toHaveCount(0);

  await seedManyCalls(company, 24);
  await page.reload();
  const cards = page.getByRole("list", { name: "Upcoming calls" }).getByRole("listitem");
  await expect(cards).toHaveCount(12);
  await expect(pager).toContainText("1 to 12 of 26");
  await expect(pager.getByRole("link", { name: "Previous Page" })).toHaveCount(0);
  await page.setViewportSize({ width: 1680, height: 900 });
  expect(await cards.evaluateAll((els) => new Set(els.map((el) => el.getBoundingClientRect().top)).size), "three full rows of four").toBe(3);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/pages-1680.png`, animations: "disabled" });
  await pager.getByRole("link", { name: "Next Page" }).click();
  await expect(cards.first()).toContainText("Prospect 11");
  await pager.getByRole("link", { name: "Next Page" }).click();
  await expect(cards).toHaveCount(2);
  await expect(pager.getByRole("link", { name: "Next Page" })).toHaveCount(0);

  // A search starts again from its first page, and fits on one.
  await page.getByRole("searchbox", { name: "Search Calls" }).fill("Prospect 24");
  await expect(cards).toHaveCount(1);
  await expect(pager).toHaveCount(0);
});

test("A card shows all Prepwon has on a call, and pointing at an item shows the words behind it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const company = `Facts Agency ${Date.now()}`;
  await signUp(page, `facts-${Date.now()}@agency.example`, company);
  await seedCallsList(company);
  await seedCallBots(company);
  await seedCallFacts(company);
  await seedTeammateCall(company, "Riley Stone");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/calls`);
  const shots = process.env.SHOTS_DIR;
  const card = page.getByRole("list", { name: "Upcoming calls" }).getByRole("listitem").first();
  for (const text of ["Ridge Roofing Co", "Dana Ortiz", "Starts In 24 Hours", "Roofing", "Report Ready", "Start With Conversion", "2Questions", "1Problem", "2Practice Calls", "In Your CRM"]) await expect(card).toContainText(text);
  // The guest's own picture; a guest without one shows initials.
  await expect(card.locator("[data-slot=avatar-image]")).toBeVisible();
  await expect(page.getByRole("list", { name: "Upcoming calls" }).getByRole("listitem").nth(1).locator("[data-slot=avatar-fallback]").first()).toBeVisible();

  await card.getByRole("button", { name: /Questions/ }).hover();
  const questions = page.getByRole("dialog", { name: "Questions: Ridge Roofing Co" });
  await expect(questions).toContainText("Who answers the phone when you are on a roof?");
  if (shots) await page.screenshot({ path: `${shots}/facts-upcoming.png`, animations: "disabled" });
  await page.getByRole("heading", { name: "Calls", level: 1 }).hover();
  await expect(questions).toHaveCount(0);

  await page.getByRole("button", { name: /^Past/ }).click();
  const past = page.getByRole("list", { name: "Past calls" }).getByRole("listitem").first();
  for (const text of ["Park Dental", "Won · $4,500", "Next Step: Kickoff, Jan 5", "Notes Ready", "Follow-Up Shared", "3Page Opens", "Accepted", "Email Drafted", "In Your CRM", "Bot Was Scheduled"]) await expect(past).toContainText(text);
  await past.getByRole("button", { name: /Notes Ready/ }).hover();
  await expect(page.getByRole("dialog", { name: "Notes Ready: Park Dental" })).toContainText("Lee wants fewer no-shows.");
  if (shots) await page.screenshot({ path: `${shots}/facts-past.png`, animations: "disabled" });
  await page.getByRole("heading", { name: "Calls", level: 1 }).hover();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Full cards stay squares that hold everything, at every width.
  for (const width of [360, 390, 768, 1280, 1440, 1680]) {
    await page.setViewportSize({ width, height: 900 });
    const box = await past.evaluate((el) => ({ off: Math.abs(el.clientWidth - el.clientHeight), spills: el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth }));
    expect(box.off, `square at ${width}px`).toBeLessThanOrEqual(1);
    expect(box.spills, `fits at ${width}px`).toBe(false);
    expect(await page.evaluate(noSideScroll), `calls at ${width}px`).toBe(true);
    if (shots && width === 390) await page.screenshot({ path: `${shots}/facts-390.png`, animations: "disabled" });
  }

  // A tap or click opens an item too, without leaving the page; the rest of the card opens the report.
  await past.getByRole("button", { name: /Accepted/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Accepted: Park Dental" })).toContainText("by Lee Park");
  await expect(page).toHaveURL(`${base()}/app/calls`);
  await page.keyboard.press("Escape");
  await past.click({ position: { x: 150, y: 150 } });
  await expect(page).toHaveURL(`${base()}/app/report/cl3`);
  expect(errors).toEqual([]);
});
