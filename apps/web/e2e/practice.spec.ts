import { expect, type Page, test } from "@playwright/test";
import { base, seedBooking, seedPracticeCalls, seedProgress, seedProspects, signUp, watch } from "./helpers";

const fitsWindow = () => document.documentElement.scrollHeight <= window.innerHeight;
const noSideScroll = () => document.documentElement.scrollWidth <= window.innerWidth;

async function ready(page: Page, name = "Practice Agency") {
  const company = `${name} ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  await signUp(page, `practice-${Date.now()}-${Math.floor(Math.random() * 1e6)}@agency.example`, company);
  await seedBooking(company);
  return company;
}

test("a rep practices a booked call from its report", async ({ page }) => {
  const errors: string[] = [];
  watch(page, errors);
  await ready(page);
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("link", { name: "Practice This Call" }).click();
  await expect(page.getByRole("heading", { name: "Dana Ortiz" })).toBeVisible();

  // The notice comes before the call, and the report's questions sit beside it.
  await expect(page.getByText("You talk to an AI playing the owner. The sound and the words are saved")).toBeVisible();
  await expect(page.getByText("When you are on a roof and the phone rings, what happens to that call?")).toBeVisible();
  await expect(page.getByText("About how many enquiries do you get in a month?")).toBeVisible();

  await page.getByRole("button", { name: "Start The Call" }).click();
  await expect(page.getByRole("status")).toHaveText("On The Call");
  await expect(page.getByRole("timer")).toHaveText("0:01");
  // The owner's voice is drawn with WebGL.
  await expect(page.getByRole("main").locator("canvas")).toBeVisible();

  // Both sides' words show up as they are spoken.
  await expect(page.getByText("Hello, this is the owner.")).toBeVisible();
  await expect(page.getByText("Hi there, how many enquiries do you get in a month?")).toBeVisible();
  await expect(page.getByText("About sixty, I think.")).toBeVisible();

  const mic = page.getByRole("group", { name: "Microphone" });
  await mic.getByRole("button").click();
  await expect(page.getByRole("status")).toHaveText("You Are Muted");
  await mic.getByRole("button").click();
  await expect(page.getByRole("status")).toHaveText("On The Call");
  await mic.getByRole("combobox").click();
  await page.getByRole("option", { name: "Fake Audio Input 2" }).click();
  await mic.getByRole("combobox").click();
  await expect(page.getByRole("option", { name: "Fake Audio Input 2" })).toHaveAttribute("data-state", "checked");
  await page.keyboard.press("Escape");

  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `on the call at ${width}px`).toBe(true);
  }
  await page.getByRole("button", { name: "End Call" }).click();
  await expect(page.getByRole("status")).toContainText(/Call ended after 0:\d\d\./);
  await expect(page.getByRole("link", { name: "See The Review" })).toHaveAttribute("href", /\/app\/practice\/bk1\/pc_\d+$/);

  await page.getByRole("button", { name: "Practice Again" }).click();
  await expect(page.getByRole("status")).toHaveText("On The Call");
  expect(errors).toEqual([]);
});

test("the microphone a rep picks is used on the next call", async ({ page }) => {
  await ready(page);
  await page.goto(`${base()}/app/practice/bk1`);
  const mic = page.getByRole("group", { name: "Microphone" }).getByRole("combobox");
  const picked = page.getByRole("option", { name: "Fake Audio Input 2" });
  await page.getByRole("button", { name: "Start The Call" }).click();
  await expect(page.getByRole("status")).toHaveText("On The Call");
  await mic.click();
  await expect(picked).toHaveAttribute("data-state", "unchecked");
  await picked.click();
  await page.getByRole("button", { name: "End Call" }).click();
  // No reload in between: the headless browser CI uses gives each microphone a new id on every page load.
  await page.getByRole("button", { name: "Practice Again" }).click();
  await expect(page.getByRole("status")).toHaveText("On The Call");
  await mic.click();
  await expect(picked).toHaveAttribute("data-state", "checked");
});

test("hanging up while it rings goes back to the start, with no error", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await ready(page);
  await page.goto(`${base()}/app/practice/bk1?voice=ringing`);
  expect(await page.evaluate(noSideScroll)).toBe(true);
  await page.getByRole("button", { name: "Start The Call" }).click();
  await expect(page.getByRole("status")).toHaveText("Ringing…");
  await page.getByRole("button", { name: "End Call" }).click();
  await expect(page.getByRole("button", { name: "Start The Call" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

test("a blocked microphone says what to do, and works once allowed", async ({ page }) => {
  await ready(page);
  await page.goto(`${base()}/app/practice/bk1?voice=blocked`);
  await page.getByRole("button", { name: "Start The Call" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Your browser is blocking the microphone");
  await page.getByRole("button", { name: "Try The Microphone Again" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("On The Call");
});

test("the call says to allow the microphone while the browser asks for it", async ({ page }) => {
  await ready(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`${base()}/app/practice/bk1?voice=asking`);
  await page.getByRole("button", { name: "Start The Call" }).click();
  await expect(page.getByRole("status")).toHaveText("Allow Your Microphone To Talk");
  expect(await page.evaluate(noSideScroll)).toBe(true);
  await expect(page.getByRole("status")).toHaveText("On The Call");
});

test("a call that does not connect can be tried again", async ({ page }) => {
  await ready(page);
  await page.goto(`${base()}/app/practice/bk1?voice=down`);
  await page.getByRole("button", { name: "Start The Call" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("The call did not connect.");
  await expect(page.getByRole("button", { name: "Start The Call" })).toBeEnabled();
});

test("a reached monthly cap says when practice is back", async ({ page }) => {
  await ready(page, "Capped Agency");
  await page.route("**/api/practice/bk1", (route) =>
    route.fulfill({ status: 429, json: { error: "cap_reached", message: "Your company used its 60 practice minutes for this month, so practice calls pause until January 1." } }),
  );
  await page.goto(`${base()}/app/practice/bk1`);
  await page.getByRole("button", { name: "Start The Call" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("practice calls pause until January 1");
});

test("a report lists its practice calls, and a review shows what was found and missed", async ({ page }) => {
  await seedPracticeCalls(await ready(page, "Reviewed Agency"));
  await page.goto(`${base()}/app/report/bk1`);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/report-missed.png`, fullPage: true });
  await page.getByRole("button", { name: /^Missed In Practice/ }).click();
  const missed = page.getByRole("dialog", { name: "Missed In Practice" });
  await expect(missed.getByText("From your last practice of this call")).toBeVisible();
  await expect(missed.getByRole("listitem")).toHaveCount(5);
  await expect(missed.getByRole("listitem").first()).toHaveText("Their Problem“When you are on a roof and the phone rings, what happens to that call?”");
  await expect(missed).not.toContainText("How many enquiries");
  await page.keyboard.press("Escape");
  // The missed question and the missed numbers carry the mark too, with the missed number moved above the one that was found.
  await expect(page.getByRole("region", { name: "Questions To Ask" }).getByText("Missed In Practice")).toHaveCount(1);
  const toAsk = page.getByRole("region", { name: "Numbers To Confirm" }).getByRole("listitem");
  await expect(toAsk.filter({ hasText: "Missed" })).toHaveCount(1);
  await expect(toAsk.first()).toContainText("Average SaleMissed");
  await expect(toAsk.nth(1)).toContainText("Leads");
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `report at ${width}px`).toBe(true);
  }
  await page.getByRole("button", { name: "More", exact: true }).click();
  const list = page.getByRole("group", { name: "Past Practice Calls" }).getByRole("menuitem");
  await expect(list).toHaveCount(4);
  await expect(list.first()).toContainText("1 Of 5 Numbers");
  await expect(list.nth(2)).toContainText("Too Short");
  await list.first().click();
  await page.waitForURL(/\/app\/practice\/bk1\/pc-ready$/);

  await expect(page.getByText("Calls during jobs may go to voicemail.")).toBeVisible();
  await expect(page.getByText("You did not get to it. Ask: “When you are on a roof and the phone rings")).toBeVisible();
  const numbers = page.getByRole("region", { name: "The Five Numbers" });
  await expect(numbers.getByText("You asked for 1 of 5")).toBeVisible();
  await expect(numbers.getByText("“How many calls come in each month?”")).toBeVisible();
  await expect(numbers.getByText("“What does a typical sale come to?”")).toBeVisible();
  await expect(page.getByRole("region", { name: "Next Step" })).toContainText("Friday at ten works.");
  await expect(page.getByText("You spoke 58% of the words, and the owner 42%.")).toBeVisible();
  const pushed = page.getByRole("region", { name: "When They Pushed Back" });
  await expect(pushed).toContainText("Owner: “Can you just send me an email?”");
  await expect(pushed).toContainText("You: “What should it cover?”");
  await expect(pushed).toContainText("Ask back: “Happy to. What should it cover so it helps you decide?”");
  // The review is one laptop screen. The words open beside it, from the start or at a quote.
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight), "review fits a laptop").toBeLessThanOrEqual(900);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/review-1440.png` });
  const conversation = page.getByRole("dialog", { name: "The Full Conversation" });
  await expect(conversation).toHaveCount(0);
  await page.getByRole("button", { name: "Full Conversation" }).click();
  await expect(conversation.getByRole("listitem")).toHaveCount(6);
  await expect(conversation.getByRole("listitem").nth(1)).toHaveText("0:04You: Thanks for taking my call.");
  await expect(conversation.locator("[aria-current]")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await numbers.getByRole("button", { name: "Read It In The Call · 1:05" }).click();
  await expect(conversation.locator("[aria-current]")).toContainText("How many calls come in each month?");
  await expect(conversation.locator("[aria-current]")).toBeInViewport();
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/review-words.png` });
  await page.keyboard.press("Escape");
  await expect(conversation).toHaveCount(0);
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `review at ${width}px`).toBe(true);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/review-${width}-full.png`, fullPage: true });
  }
});

test("a failed review can be written again, and a short or silent call says so", async ({ page }) => {
  await seedPracticeCalls(await ready(page, "Unlucky Agency"));
  await page.goto(`${base()}/app/practice/bk1/pc-failed`);
  await expect(page.getByRole("heading", { name: "The Review Was Not Written" })).toBeVisible();
  await page.getByRole("button", { name: "Write The Review Again" }).click();
  await expect(page.getByText("It could not be started.")).toHaveCount(0);
  await page.goto(`${base()}/app/practice/bk1/pc-short`);
  await expect(page.getByRole("heading", { name: "Too Short To Review" })).toBeVisible();
  await page.getByRole("button", { name: "Full Conversation" }).click();
  await expect(page.getByRole("dialog", { name: "The Full Conversation" })).toContainText("Thanks for taking my call.");
  await page.goto(`${base()}/app/practice/bk1/pc-unheard`);
  await expect(page.getByRole("heading", { name: "You Were Not Heard" })).toBeVisible();
  await expect(page.getByText("Allow the microphone for this site")).toBeVisible();
  expect((await page.goto(`${base()}/app/practice/bk1/pc-none`))?.status()).toBe(404);
});

test("a rep practices with an owner from any industry", async ({ page }) => {
  await signUp(page, `practice-${Date.now()}-${Math.floor(Math.random() * 1e6)}@agency.example`, `Open Agency ${Date.now()}`);
  await page.goto(`${base()}/app`);
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Practice", level: 1 })).toBeVisible();
  const industries = page.getByRole("radiogroup", { name: "Who Do You Want To Call?" });
  await expect(industries.getByRole("radio")).toHaveCount(18);
  const card = page.getByRole("region", { name: "Roofing" });
  await expect(card.getByText("Talks freely")).toBeVisible();
  await industries.getByText("Dental").click();
  await page.getByText("Doubtful").click();
  await expect(page.getByRole("region", { name: "Dental" }).getByText("Paid an agency before")).toBeVisible();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `picker at ${width}px`).toBe(true);
  }
  // One click starts the call. Who answers is not known until it does.
  await page.getByRole("button", { name: "Start The Call" }).click();
  await page.waitForURL(/\/app\/practice\/industry\?industry=dental&mood=burned$/);
  await expect(page.getByRole("heading", { name: "Questions For Dental" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Robin Example" })).toBeVisible();
  await expect(page.getByText("Example Dental")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("On The Call");
  await page.setViewportSize({ width: 360, height: 740 });
  expect(await page.evaluate(noSideScroll)).toBe(true);
  await page.getByRole("button", { name: "End Call" }).click();
  await expect(page.getByRole("link", { name: "See The Review" })).toHaveAttribute("href", /\/app\/practice\/industry\/pc_\d+$/);

  // Reloading the call's address must not start another call.
  await page.reload();
  await expect(page.getByRole("button", { name: "Start The Call" })).toBeEnabled();
  await expect(page.getByRole("heading", { name: "Dental", exact: true })).toBeVisible();
});

test("the Practice page stands still while nothing happens, so leaving it is never held up", async ({ page }) => {
  await ready(page);
  // React reports every update to this hook, as it does to its browser extension.
  await page.addInitScript(() => {
    const w = window as unknown as { updates: number; __REACT_DEVTOOLS_GLOBAL_HOOK__: object };
    w.updates = 0;
    w.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, renderers: new Map(), inject: () => 1, onCommitFiberRoot: () => w.updates++, onCommitFiberUnmount: () => {} };
  });
  await page.goto(`${base()}/app/practice`);
  await expect(page.getByRole("region", { name: "Ridge Roofing Co" }).locator("canvas")).toBeVisible();
  const updates = () => page.evaluate(() => (window as unknown as { updates: number }).updates);
  expect(await updates()).toBeGreaterThan(0);
  await expect
    .poll(async () => {
      const before = await updates();
      await page.waitForTimeout(1000);
      return (await updates()) - before;
    }, "updates in a second")
    .toBeLessThan(5);
});

test("a rep practices with a prospect on the calendar", async ({ page }) => {
  const company = await ready(page);
  await seedProspects(company, 14);
  await page.goto(`${base()}/app/practice`);
  const next = page.getByRole("group", { name: "Your Next Calls" });
  // The next call is picked, and a prospect with no report yet is not offered.
  await expect(next.getByRole("radio")).toHaveCount(6);
  await expect(next.getByRole("radio", { name: /^Ridge Roofing Co/ })).toBeChecked();
  const card = page.getByRole("region", { name: "Ridge Roofing Co" });
  await expect(card.getByText("Prepwon plays Dana Ortiz")).toBeVisible();
  // The person's own picture, on their tile and beside the start; someone without one shows initials.
  await expect(next.getByText("Ridge Roofing Co").locator("xpath=ancestor::label").locator("[data-slot=avatar-image]")).toBeVisible();
  await expect(card.locator("[data-slot=avatar-image]")).toBeVisible();
  await expect(next.getByText("Prospect 1 Dental Care").locator("xpath=ancestor::label").locator("[data-slot=avatar-fallback]")).toHaveText("P1");
  await expect(page.getByRole("radiogroup", { name: "Owner's Mood" })).toHaveCount(0);
  const shots = process.env.SHOTS_DIR;
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `prospects at ${width}px`).toBe(true);
    if (shots) await page.screenshot({ path: `${shots}/prospects-${width}.png`, fullPage: true });
  }
  // Everything on one laptop screen. On a phone the start stays in view, at the top of the page and at its end.
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await page.evaluate(fitsWindow), "page fits a laptop").toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: "Start The Call" })).toBeInViewport({ ratio: 1 });
  if (shots) await page.screenshot({ path: `${shots}/phone.png` });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.getByRole("button", { name: "Start The Call" })).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => window.scrollTo(0, 0));
  // Fifteen prospects, six at a time. Turning the page moves nothing below it, and the pick stays.
  const pages = page.getByRole("navigation", { name: "Your Next Calls Pages" });
  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(pages.getByText("1 to 6 of 15")).toBeVisible();
    // Where the industries start, from the top of the page.
    const below = () => page.getByRole("group", { name: "Any Industry" }).evaluate((e) => Math.round(e.getBoundingClientRect().top + window.scrollY));
    // The page settles one frame after the window changes size, so read it once it has stopped moving.
    let before = NaN;
    await expect
      .poll(async () => {
        const last = before;
        before = await below();
        return before === last;
      })
      .toBe(true);
    await expect(pages.getByRole("button", { name: "Previous Calls" })).toBeDisabled();
    await pages.getByRole("button", { name: "Next Calls" }).click();
    await expect(next.getByRole("radio")).toHaveCount(6);
    expect(await below()).toBe(before);
    await pages.getByRole("button", { name: "Next Calls" }).click();
    await expect(pages.getByText("13 to 15 of 15")).toBeVisible();
    await expect(next.getByRole("radio")).toHaveCount(3);
    await expect(pages.getByRole("button", { name: "Next Calls" })).toBeDisabled();
    expect(await below()).toBe(before);
    if (shots) await page.screenshot({ path: `${shots}/prospects-last-${width}.png`, fullPage: true });
    await expect(card.getByRole("heading", { name: "Ridge Roofing Co" })).toBeVisible();
    await pages.getByRole("button", { name: "Previous Calls" }).click();
    await pages.getByRole("button", { name: "Previous Calls" }).click();
  }
  await expect(page.getByText("Prospect 15")).toHaveCount(0);
  // Typing finds a prospect on a later page, by business or by person, and industries too.
  const search = page.getByRole("searchbox", { name: "Search Prospects And Industries" });
  const anyIndustry = page.getByRole("group", { name: "Any Industry" });
  await search.fill("prospect 14");
  await expect(next.getByRole("radio")).toHaveCount(1);
  await expect(pages).toHaveCount(0);
  await expect(anyIndustry).toHaveCount(0);
  if (shots) await page.screenshot({ path: `${shots}/prospects-search.png`, fullPage: true });
  await next.getByText("Prospect 14").click();
  await expect(page.getByRole("region", { name: "Prospect 14 Dental Care" })).toBeVisible();
  await search.fill("dana");
  await expect(next.getByRole("radio", { name: /^Ridge Roofing Co/ })).toHaveCount(1);
  await search.fill("dental");
  await expect(pages.getByText("1 to 6 of 14")).toBeVisible();
  await expect(anyIndustry.getByRole("radio")).toHaveCount(1);
  if (shots) await page.screenshot({ path: `${shots}/prospects-search-both.png`, fullPage: true });
  await search.fill("zzz");
  await expect(page.getByText("Nothing matches “zzz”.")).toBeVisible();
  await search.fill("");
  // An industry still has its moods.
  await page.getByRole("group", { name: "Any Industry" }).getByText("Trucking").click();
  await expect(page.getByRole("radiogroup", { name: "Owner's Mood" })).toBeVisible();
  await next.getByText("Ridge Roofing Co").click();
  await page.getByRole("button", { name: "Start The Call" }).click();
  await page.waitForURL(/\/app\/practice\/bk1$/);
  await expect(page.getByRole("status")).toHaveText("On The Call");
});

test("a prospect's practice calls are on the Practice page too, by business", async ({ page }) => {
  await seedPracticeCalls(await ready(page));
  await page.goto(`${base()}/app/practice`);
  await page.getByRole("button", { name: "Practice Calls" }).click();
  const list = page.getByRole("dialog", { name: "Practice Calls" });
  await expect(list.getByRole("link").first()).toHaveAttribute("href", /\/app\/practice\/bk1\/pc-/);
});

test("a practice call plays back, from any line, and its sound can be deleted", async ({ page }) => {
  await seedPracticeCalls(await ready(page));
  await page.goto(`${base()}/app/practice/bk1/pc-ready`);
  const openWords = page.getByRole("button", { name: "Full Conversation" });
  await openWords.click();
  const talk = page.getByRole("dialog", { name: "The Full Conversation" });
  const sound = talk.getByLabel("The Call's Sound");
  await expect(sound).toBeVisible();
  await expect.poll(() => sound.evaluate((a: HTMLAudioElement) => a.duration)).toBe(10);
  // The recording began two seconds into the call, so the line at 0:04 is two seconds in.
  await talk.getByRole("button", { name: "Play From 0:04" }).click();
  await expect.poll(() => sound.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThanOrEqual(2);
  expect(await sound.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeLessThan(5);
  await sound.evaluate((a: HTMLAudioElement) => a.pause());
  const shots = process.env.SHOTS_DIR;
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `sound at ${width}px`).toBe(true);
    // Sized to a player, not to the panel.
    expect((await sound.boundingBox())!.width).toBeLessThanOrEqual(384);
    if (shots) await page.screenshot({ path: `${shots}/sound-${width}.png`, fullPage: true });
  }
  await talk.getByRole("button", { name: "Delete Sound" }).click();
  await talk.getByRole("button", { name: "Keep It" }).click();
  await talk.getByRole("button", { name: "Delete Sound" }).click();
  await talk.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(talk.getByRole("status")).toContainText("The sound of this call was deleted.");
  await expect(sound).toHaveCount(0);
  await expect(talk.getByText("Thanks for taking my call.")).toBeVisible();

  await page.goto(`${base()}/app/practice/bk1/pc-failed`);
  await openWords.click();
  await expect(page.getByText("The sound of this call was not saved. Its words are below.")).toBeVisible();
  // A call from before sound was kept says nothing about it.
  await page.goto(`${base()}/app/practice/bk1/pc-short`);
  await openWords.click();
  await expect(talk).toBeVisible();
  await expect(page.getByLabel("The Call's Sound")).toHaveCount(0);
});

test("Surprise Me calls one of the industries", async ({ page }) => {
  await ready(page);
  await page.goto(`${base()}/app/practice`);
  await page.getByText("Surprise Me").click();
  await page.getByRole("button", { name: "Start The Call" }).click();
  await page.waitForURL(/\/app\/practice\/industry\?industry=[a-z]+&mood=vague$/);
  await expect(page.getByRole("heading", { name: /^Questions For / })).toBeVisible();
});

test("an address with an industry we do not have goes to the picker", async ({ page }) => {
  await ready(page);
  await page.goto(`${base()}/app/practice/industry?industry=nothing&mood=busy`);
  await page.waitForURL(/\/app\/practice$/);
});

test("past calls with no booking are listed, reviewed and practiced again", async ({ page }) => {
  await seedPracticeCalls(await ready(page, "Regular Agency"), null);
  await page.goto(`${base()}/app/practice`);
  await page.getByText("Dental", { exact: true }).first().click();
  await expect(page.getByText("Best: 1 Of 5")).toHaveCount(1);
  await page.getByRole("button", { name: "Practice Calls" }).click();
  const list = page.getByRole("dialog", { name: "Practice Calls" });
  await expect(list.getByRole("listitem")).toHaveCount(4);
  await expect(list.getByRole("listitem").first()).toContainText("Dental");
  await list.getByRole("link").first().click();
  await page.waitForURL(/\/app\/practice\/industry\/pc-ready$/);
  await expect(page.getByText("Robin Example · Dental")).toBeVisible();
  await expect(page.getByRole("region", { name: "The Five Numbers" })).toContainText("You asked for 1 of 5");
  await expect(page.getByRole("link", { name: "Practice Again" })).toHaveAttribute("href", "/app/practice/industry?industry=dental&mood=burned");
  await page.goto(`${base()}/app/practice/industry/pc-failed`);
  await page.getByRole("button", { name: "Write The Review Again" }).click();
  await page.waitForURL(/\/app\/practice\/industry\/pc-failed/);
  await expect(page.getByText("It could not be started.")).toHaveCount(0);
  // A booking's calls stay on its own report.
  expect((await page.goto(`${base()}/app/practice/bk1/pc-ready`))?.status()).toBe(404);
});

test("progress opens beside the Practice page: more calls first, then what is missed most, for the team too", async ({ page }) => {
  const company = await ready(page, "Progress Agency");
  await page.goto(`${base()}/app/practice`);
  // Nothing to open before the first call.
  await expect(page.getByRole("button", { name: "Start The Call" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Progress", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Practice Calls" })).toHaveCount(0);

  await seedProgress(company);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  expect(await page.evaluate(fitsWindow), "page fits a laptop").toBe(true);
  await page.getByRole("button", { name: "Progress", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Progress" });
  const mine = panel.getByRole("region", { name: "Your Progress" });
  await expect(mine.getByText("Last 4 Reviewed Calls")).toBeVisible();
  await expect(mine.getByRole("listitem")).toHaveCount(7);
  await expect(mine.getByRole("listitem").filter({ hasText: "Most Missed" })).toContainText("1 of 4");
  await expect(mine.getByText("“Out of every $100 from a sale", { exact: false })).toBeVisible();
  const team = panel.getByRole("region", { name: "Team Progress" });
  await expect(team.getByRole("heading", { name: "Sam Rivera" })).toBeVisible();
  await expect(team.getByText("Last 2 Reviewed Calls")).toBeVisible();
  await expect(team.getByText("Most Missed")).toHaveCount(0);
  const shots = process.env.SHOTS_DIR;
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `progress at ${width}px`).toBe(true);
    if (shots) await page.screenshot({ path: `${shots}/progress-${width}.png` });
  }
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);

  // Six calls: five on the first page, and the oldest on the next, without closing the list.
  await page.getByRole("button", { name: "Practice Calls" }).click();
  const list = page.getByRole("dialog", { name: "Practice Calls" });
  await expect(list.getByRole("listitem")).toHaveCount(5);
  await expect(list.getByText("1 to 5 of 6")).toBeVisible();
  await expect(list.getByRole("link", { name: "Previous Page" })).toHaveCount(0);
  await list.getByRole("link", { name: "Next Page" }).click();
  await expect(list.getByText("6 to 6 of 6")).toBeVisible();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await list.getByRole("link", { name: "Previous Page" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(5);
  if (shots) await page.screenshot({ path: `${shots}/practice-calls.png` });
});

test("a report's header stays short, with past practice calls behind More", async ({ page }) => {
  const company = await ready(page, "Many Calls Agency");
  await seedProgress(company, "bk1");
  await page.goto(`${base()}/app/report/bk1`);
  const main = page.locator("#main");
  await expect(page.getByRole("region", { name: "Practice Calls" })).toHaveCount(0);
  await expect(main.getByText("Report Ready")).toHaveCount(0);
  const more = page.getByRole("button", { name: "More", exact: true });
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/report-header-${width}.png` });
    // One row of buttons, on a phone too. Both are read in one step: the page moves 8px a frame after its width passes 768px.
    const buttons = more.or(main.getByRole("link", { name: "Open Live Call" }));
    await expect(buttons).toHaveCount(2);
    const tops = await buttons.evaluateAll((all) => all.map((button) => button.getBoundingClientRect().y));
    expect(tops[0]).toBe(tops[1]);
    await more.click();
    // The newest five, then the Practice page for the rest.
    await expect(page.getByRole("group", { name: "Past Practice Calls" }).getByRole("menuitem")).toHaveCount(6);
    expect(await page.evaluate(noSideScroll), `menu at ${width}px`).toBe(true);
    if (process.env.SHOTS_DIR) await page.waitForTimeout(300);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/report-menu-${width}.png` });
    await page.keyboard.press("Escape");
  }
  await more.click();
  await page.getByRole("menuitem", { name: "All Practice Calls" }).click();
  await page.waitForURL(`${base()}/app/practice?calls=1`);
  await expect(page.getByRole("dialog", { name: "Practice Calls" }).getByRole("listitem")).toHaveCount(5);
});
