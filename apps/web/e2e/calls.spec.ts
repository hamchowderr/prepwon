import { expect, type Locator, type Page, test } from "@playwright/test";
import { base, seedCallBots, seedCallFacts, seedCallsList, seedCancelledCalls, seedManyCalls, seedTeammateCall, signUp } from "./helpers";

const noSideScroll = () => document.documentElement.scrollWidth <= window.innerWidth;

/** Nothing in a card spills out, cards side by side are the same height, and the fullest in each row has no gap taller than a line of text. */
async function fitsItsContent(cards: Locator, width: number) {
  const boxes = await cards.evaluateAll((els) =>
    els.map((el) => {
      const card = el.getBoundingClientRect();
      const parts = [...el.children].map((c) => c.getBoundingClientRect()).sort((a, b) => a.top - b.top);
      const edges = [card.top, ...parts.flatMap((p) => [p.top, p.bottom]), card.bottom];
      let gap = 0;
      for (let i = 0; i < edges.length; i += 2) gap = Math.max(gap, edges[i + 1]! - edges[i]!);
      return { top: Math.round(card.top), height: card.height, gap, spills: el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth };
    }),
  );
  expect(boxes.length).toBeGreaterThan(0);
  for (const box of boxes) expect(box.spills, `fits at ${width}px`).toBe(false);
  for (const top of new Set(boxes.map((b) => b.top))) {
    const row = boxes.filter((b) => b.top === top);
    const heights = row.map((b) => b.height);
    expect(Math.max(...heights) - Math.min(...heights), `even row at ${width}px`).toBeLessThanOrEqual(1);
    expect(Math.min(...row.map((b) => b.gap)), `no empty space at ${width}px`).toBeLessThanOrEqual(24);
  }
}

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
  await expect(page.getByRole("list", { name: "Past calls" }).locator("> li")).toHaveCount(1);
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
    await fitsItsContent(list.getByRole("listitem"), width);
    const shots = process.env.SHOTS_DIR;
    if (shots && (width === 390 || width === 1440)) await page.screenshot({ path: `${shots}/calls-${width}.png`, fullPage: true });
  }
  await list.getByRole("link").first().click();
  await expect(page).toHaveURL(`${base()}/app/report/cl1`);
  expect(errors).toEqual([]);
});

test("A call with no bot says Add Bot, and one click adds it", async ({ page }) => {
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
  await expect(popup).toContainText("pick Don't Record");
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
  await expect(past.getByRole("button", { name: /Bot/ })).toHaveCount(0);

  await page.getByRole("button", { name: /^Upcoming/ }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await on.click();
  await expect(popup).toBeVisible();
  expect(await page.evaluate(noSideScroll)).toBe(true);
  if (shots) await page.screenshot({ path: `${shots}/bots-390.png`, animations: "disabled" });
  expect(errors).toEqual([]);
});

for (const desktop of [false, true])
  test(`A call is set to be recorded another way ${desktop ? "by a rep with the desktop app" : "in a browser"}`, async ({ browser }) => {
    // The desktop app's window says Electron in its browser name.
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...(desktop && { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Prepwon/0.1.0 Chrome/144.0.0.0 Electron/45.8.2 Safari/537.36" }) });
    const company = `Record Agency ${desktop} ${Date.now()}`;
    await signUp(page, `record-${desktop}-${Date.now()}@agency.example`, company);
    await seedCallsList(company);
    await seedCallBots(company);
    await page.goto(`${base()}/app/calls`);
    const shots = process.env.SHOTS_DIR;
    const first = page.getByRole("list", { name: "Upcoming calls" }).locator("> li").first();
    const pick = async (way: string) => {
      await first.getByRole("button", { name: "More: Dana Ortiz" }).click();
      await page.getByRole("menuitemradio", { name: way }).click();
    };

    await pick("Meeting Bot");
    await expect(first.getByRole("button", { name: /^Bot Joins/ })).toBeVisible();
    await first.getByRole("button", { name: "More: Dana Ortiz" }).click();
    await expect(page.getByRole("menuitemradio")).toHaveText(desktop ? ["Meeting Bot", "On This Computer", "Don't Record"] : ["Meeting Bot", "Don't Record"]);
    await expect(page.getByRole("menuitemradio", { name: "Meeting Bot" })).toBeChecked();
    if (shots) await page.screenshot({ path: `${shots}/record-menu-${desktop}.png`, animations: "disabled" });
    await page.getByRole("menuitemradio", { name: "Don't Record" }).click();
    await expect(first.getByRole("button", { name: /^Not Recorded/ })).toBeVisible();
    if (desktop) {
      await pick("On This Computer");
      await expect(first.getByRole("button", { name: /^On A Computer/ })).toBeVisible();
      if (shots) await page.screenshot({ path: `${shots}/record-computer.png`, animations: "disabled" });
    }
    await page.reload();
    await expect(first.getByRole("button", { name: desktop ? /^On A Computer/ : /^Not Recorded/ })).toBeVisible();
    await fitsWindow(page, "after a choice");
    await pick("Meeting Bot");
    await expect(first.getByRole("button", { name: /^Bot Joins/ })).toBeVisible();
    await page.close();
  });

/** On a computer, the page never scrolls. */
async function fitsWindow(page: Page, at: string) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), `no scrolling ${at}`).toBeLessThanOrEqual(0);
}

test("A long list of calls is split into pages that fit the window", async ({ page }) => {
  const company = `Pages Agency ${Date.now()}`;
  await signUp(page, `pages-${Date.now()}@agency.example`, company);
  await seedCallsList(company);
  await page.goto(`${base()}/app/calls`);
  const pager = page.getByRole("navigation", { name: "Calls Pages" });
  await expect(page.getByRole("list", { name: "Upcoming calls" })).toBeVisible();
  await expect(pager).toHaveCount(0);

  await seedManyCalls(company, 24);
  await page.reload();
  const cards = page.getByRole("list", { name: "Upcoming calls" }).locator("> li");
  await page.setViewportSize({ width: 1680, height: 900 });
  await expect(cards).toHaveCount(12);
  await expect(pager).toContainText("1 to 12 of 26");
  await expect(pager.getByRole("link", { name: "Previous Page" })).toHaveCount(0);
  expect(await cards.evaluateAll((els) => new Set(els.map((el) => el.getBoundingClientRect().top)).size), "three full rows of four").toBe(3);
  await fitsWindow(page, "at 1680 by 900");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/pages-1680.png`, animations: "disabled" });
  await pager.getByRole("link", { name: "Next Page" }).click();
  await expect(cards.first()).toContainText("Prospect 11");
  await pager.getByRole("link", { name: "Next Page" }).click();
  await expect(cards).toHaveCount(2);
  await expect(pager.getByRole("link", { name: "Next Page" })).toHaveCount(0);

  // A shorter or narrower window holds fewer cards, always in full rows; a phone keeps one long column.
  await page.goto(`${base()}/app/calls`);
  for (const [width, height, count] of [[1920, 960, 12], [1440, 780, 6], [1366, 657, 6], [1280, 720, 4], [390, 844, 12]] as const) {
    await page.setViewportSize({ width, height });
    await expect(cards, `${width} by ${height}`).toHaveCount(count);
    if (width > 390) await fitsWindow(page, `at ${width} by ${height}`);
    expect(await page.evaluate(noSideScroll), `calls at ${width}px`).toBe(true);
  }
  await page.setViewportSize({ width: 1680, height: 900 });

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
  const card = page.getByRole("list", { name: "Upcoming calls" }).locator("> li").first();
  for (const text of ["Ridge Roofing Co", "Dana Ortiz", "Starts In 24 Hours", "Roofing", "Report Ready", "Start With Conversion", "Likely Problems", "Quotes may go out as one price", "Calls during jobs may go to voicemail.", "2Questions", "2Practice Calls", "In Your CRM"]) await expect(card).toContainText(text);
  // The guest's own picture; a guest without one shows initials.
  await expect(card.locator("[data-slot=avatar-image]")).toBeVisible();
  await expect(page.getByRole("list", { name: "Upcoming calls" }).locator("> li").nth(1).locator("[data-slot=avatar-fallback]").first()).toBeVisible();

  // A researched call beside one with no report yet still makes an even row.
  await fitsItsContent(page.getByRole("list", { name: "Upcoming calls" }).locator("> li"), 1440);

  await card.getByRole("button", { name: /Questions/ }).hover();
  const questions = page.getByRole("dialog", { name: "Questions: Ridge Roofing Co" });
  await expect(questions).toContainText("Who answers the phone when you are on a roof?");
  if (shots) await page.screenshot({ path: `${shots}/facts-upcoming.png`, animations: "disabled" });
  await page.getByRole("heading", { name: "Calls", level: 1 }).hover();
  await expect(questions).toHaveCount(0);

  await page.getByRole("button", { name: /^Past/ }).click();
  const past = page.getByRole("list", { name: "Past calls" }).locator("> li").first();
  for (const text of ["Park Dental", "Won · $4,500", "Next Step: Kickoff, Jan 5", "Notes Ready", "Follow-Up Shared", "3Page Opens", "Accepted", "Email Drafted", "In Your CRM", "Bot Was Scheduled"]) await expect(past).toContainText(text);
  await past.getByRole("button", { name: /Notes Ready/ }).hover();
  await expect(page.getByRole("dialog", { name: "Notes Ready: Park Dental" })).toContainText("Lee wants fewer no-shows.");
  if (shots) await page.screenshot({ path: `${shots}/facts-past.png`, animations: "disabled" });
  await page.getByRole("heading", { name: "Calls", level: 1 }).hover();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Full cards hold everything with no empty space, at every width.
  for (const width of [360, 390, 768, 1280, 1440, 1680]) {
    await page.setViewportSize({ width, height: 900 });
    await fitsItsContent(past, width);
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

test("A call can be removed or ruled out as a sales call, cancelled ones all at once, and each undone", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const company = `Remove Agency ${Date.now()}`;
  await signUp(page, `remove-${Date.now()}@agency.example`, company);
  await seedCallsList(company);
  await seedCallFacts(company);
  await seedCancelledCalls(company, 3);
  await page.goto(`${base()}/app/calls`);
  const shots = process.env.SHOTS_DIR;
  const status = page.getByRole("status");
  const upcoming = page.getByRole("list", { name: "Upcoming calls" }).locator("> li");

  await upcoming.first().getByRole("button", { name: "More: Ridge Roofing Co" }).click();
  if (shots) await page.screenshot({ path: `${shots}/remove-menu.png`, animations: "disabled" });
  await page.getByRole("menuitem", { name: "Not A Sales Call" }).click();
  await expect(status).toContainText("Ridge Roofing Co is no longer a sales call.");
  await expect(upcoming).toHaveCount(1);
  await expect(page).toHaveURL(`${base()}/app/calls`);
  await status.getByRole("button", { name: "Undo" }).click();
  await expect(upcoming).toHaveCount(2);
  await expect(status).toHaveCount(0);

  // A past call can only be removed.
  await page.getByRole("button", { name: /^Past/ }).click();
  await page.getByRole("button", { name: "More: Park Dental" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Remove"]);
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await expect(page.getByText("No past calls.")).toBeVisible();

  await page.getByRole("button", { name: /^Cancelled/ }).click();
  const cancelled = page.getByRole("list", { name: "Cancelled calls" }).getByRole("listitem");
  await expect(cancelled).toHaveCount(4);
  await page.getByRole("button", { name: "Remove All 4" }).click();
  await expect(page.getByText("No cancelled calls.")).toBeVisible();
  await expect(status).toContainText("Removed 4 cancelled calls.");
  // The message is as wide as its words, and fits a phone.
  expect((await status.boundingBox())!.width).toBeLessThan(400);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(noSideScroll)).toBe(true);
  if (shots) await page.screenshot({ path: `${shots}/remove-390.png`, animations: "disabled" });
  await status.getByRole("button", { name: "Undo" }).click();
  await expect(cancelled).toHaveCount(4);
  await page.reload();
  await page.getByRole("button", { name: /^Past/ }).click();
  await expect(page.getByText("No past calls.")).toBeVisible();
  expect(errors).toEqual([]);
});
