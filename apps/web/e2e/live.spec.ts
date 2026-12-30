import { expect, type Page, test } from "@playwright/test";
import { CALL_ID, EARLY_CALL_ID, FULL_CALL_ID, SCREEN_TOKEN, SECOND_CALL_ID } from "./api-stub";
import { base, seedLiveCalls, signUp, watch } from "./helpers";

const step = async () => {
  const res = await fetch(`${process.env.PREPWON_E2E_API}/__step`, { method: "POST" });
  expect(res.ok).toBe(true);
};

/** One of the tabs beside the question. */
const tab = (page: Page, name: "What They Said" | "Numbers" | "Fixes" | "Transcript") => page.getByRole("tab", { name: new RegExp(`^${name}`) });
/** Every number of the call, in the side panel. */
const allNumbers = async (page: Page, look: (panel: ReturnType<Page["getByRole"]>) => Promise<void>) => {
  await tab(page, "Numbers").click();
  await page.getByRole("button", { name: "All Numbers" }).click();
  await look(page.getByRole("dialog"));
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
};

/** The rep's screen fits its window: no scrolling, the question, the gap and the buttons in view, and nothing shown cut off. */
async function roomFits(page: Page, at: string) {
  const inView = async (name: string, locator: ReturnType<Page["getByTestId"]>) => await expect(locator, `${name} ${at}`).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => [document.documentElement.scrollHeight - window.innerHeight, document.documentElement.scrollWidth - window.innerWidth]), `no scrolling ${at}`).toEqual([0, 0]);
  await inView("the question", page.getByTestId("ask-next"));
  if (await page.getByTestId("gap").count()) await inView("the gap", page.getByTestId("gap"));
  // One thing to say, and one panel beside it that a glance can take in.
  await expect(page.getByRole("tabpanel"), `one panel ${at}`).toHaveCount(1);
  expect(await page.getByRole("tabpanel").getByRole("listitem").count(), `few things beside the question ${at}`).toBeLessThanOrEqual(12);
  if (await page.getByTestId("board").isVisible()) {
    await inView("the five numbers", page.getByTestId("board"));
    // A number sits next to its name, and the words under the name use the row's height.
    const rows = await page.getByTestId("board").locator("li").evaluateAll((all) =>
      all.map((li) => {
        const [value, words] = [...li.children].map((e) => e.getBoundingClientRect());
        return { apart: Math.round(words!.left - value!.right), used: words!.height / li.getBoundingClientRect().height };
      }),
    );
    expect(rows).toHaveLength(5);
    for (const r of rows) {
      expect(r.apart, `a gap between a number and its name ${at}`).toBeLessThanOrEqual(24);
      expect(r.used, `how much of a row its words use ${at}`).toBeGreaterThan(0.4);
    }
  }
  if (await page.getByTestId("fixes").isVisible()) await inView("the first fix", page.getByTestId("fixes").locator('[role="listitem"], p').first());
  await inView("the buttons", page.getByRole("button", { name: /The Numbers$/ }));
  // No strip of numbers leaves one alone on a row, and every column reaches the foot of the page.
  const strips = await page.getByTestId("board").locator("xpath=..").locator("ul:not([data-testid=board]):not([data-testid=checks])").evaluateAll((all) => all.filter((ul) => ul.getClientRects().length).map((ul) => new Set([...ul.children].map((li) => li.getBoundingClientRect().top)).size));
  for (const rows of strips) expect(rows, `rows in a strip ${at}`).toBe(1);
  const blank = await page.locator("main > div").evaluateAll((columns) => {
    const foot = document.querySelector("footer")!.getBoundingClientRect().top;
    const filled = (e: Element) => getComputedStyle(e).borderTopWidth !== "0px" || getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)";
    return columns.map((c) => Math.round(foot - (filled(c) ? c : c.lastElementChild!).getBoundingClientRect().bottom));
  });
  expect(blank, `two columns ${at}`).toHaveLength(2);
  expect(Math.max(...blank), `blank under a column ${at}: ${blank}`).toBeLessThanOrEqual(24);
  // Every part that shows is whole: none is cut by the column it sits in, and no column scrolls.
  const cut = await page.locator("main").evaluate((main) => {
    const foot = document.querySelector("footer")!.getBoundingClientRect().top;
    const out: string[] = [];
    for (const e of main.querySelectorAll<HTMLElement>("p, li, dd, [role=listitem]")) {
      const r = e.getBoundingClientRect();
      if (getComputedStyle(e).visibility === "hidden" || !r.height) continue;
      if (r.bottom > foot + 1) out.push(`under the buttons: ${e.innerText}`);
      for (let box = e.parentElement; box && box !== main; box = box.parentElement) {
        if (getComputedStyle(box).overflowY === "visible") continue;
        const b = box.getBoundingClientRect();
        if (r.bottom > b.bottom + 1 || r.top < b.top - 1) out.push(`cut: ${e.innerText}`);
      }
    }
    return out;
  });
  expect(cut, at).toEqual([]);
}

const noSideScroll = () => document.documentElement.scrollWidth <= window.innerWidth;

test("a recorded call replays through the rep's screen and the prospect sees only what they said", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  watch(page, errors);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, `live-${Date.now()}@agency.example`, `Live Agency ${Date.now()}`);

  await page.goto(`${base()}/app/live/${CALL_ID}`);
  await roomFits(page, "before anyone speaks");
  // Before the first step: the lines to open with, and room for the next question. Why they booked was settled by phone.
  await expect(page.getByTestId("ask-next")).toContainText("Open The Call");
  await expect(page.getByTestId("ask-next").getByRole("listitem")).toHaveCount(2);
  await expect(page.getByTestId("ask-next").getByRole("listitem").last()).toContainText("Have A Pen Ready");
  await expect(page.getByTestId("confirmed")).toHaveText("Confirmed Before The Call · Your NotesWhy They BookedTwo leaks went unanswered last weekThe Invite ArrivedConfirmed");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/opening-1440.png` });
  await expect(page.getByTestId("stream-status")).toHaveText("Live");
  // The panel holds what helps now; the numbers are one press away.
  await expect(tab(page, "What They Said")).toHaveAttribute("aria-selected", "true");
  await tab(page, "Numbers").click();
  await expect(page.locator('[data-lever="leads"]').getByText("Est")).toBeVisible();
  await expect(page.locator('[data-lever="margin"]')).toContainText("Kept From Each Sale Before Overhead");

  // The prospect's link, opened with no sign-in, shows nothing until the rep shares.
  await page.getByRole("button", { name: "Their Screen" }).click();
  const screenUrl = await page.getByRole("menuitem", { name: "Preview Their Screen" }).getAttribute("href");
  await page.keyboard.press("Escape");
  expect(screenUrl).toBe(`${base()}/screen/org/${CALL_ID}?token=${SCREEN_TOKEN}`);
  const prospect = await (await browser.newContext()).newPage();
  watch(prospect, errors);
  await prospect.goto(screenUrl!);
  await expect(prospect.getByTestId("waiting")).toBeVisible();
  await expect(prospect.locator("body")).not.toContainText("leaks went unanswered");

  // Step one: the leads number arrives without a reload.
  await step();
  await expect(page.getByTestId("ask-next")).toContainText("what happens to that call?");
  // "We miss a lot of calls" is a habit, so the last time it happened is asked for first.
  await expect(page.getByTestId("ask-next")).toContainText("Ask Next · Ask For A Real Example");
  await expect(page.getByTestId("ask-next")).not.toContainText("Open The Call");
  await expect(page.getByTestId("ask-next").getByRole("heading")).toHaveText("“When was the last time that happened? Walk me through it, step by step.”");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/example-ask.png` });
  await expect(page.locator('[data-lever="leads"]').getByText("Said")).toBeVisible();
  await expect(page.locator('[data-lever="leads"] [data-testid="board-value"]')).toHaveText("600");
  await tab(page, "What They Said").click();
  await expect(page.getByText("Hire a second crew next spring")).toBeVisible();
  // The transcript moves with every line, so it shows only when asked for.
  await expect(page.getByLabel("Transcript", { exact: true }).first()).toBeHidden();
  await tab(page, "Transcript").click();
  await expect(page.getByRole("region", { name: "Transcript" })).toContainText("About fifty a month");

  // The gap is found and no price is named yet: a pushback the report expects is settled first.
  await step();
  await expect(page.getByTestId("example")).toContainText("Last Tuesday a lady rang about a leak");
  await expect(page.getByTestId("ask-next").getByRole("heading")).toHaveText("“What have you tried for this, what worked and what didn’t?”");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/tried-ask.png` });
  await step();
  await expect(page.getByTestId("tried")).toHaveText("What They Tried Before“We paid an answering service last year, and they got the addresses wrong”");
  await expect(page.getByTestId("ask-next")).toContainText("Ask Next · Before They Say It: Says Their CRM Does It");
  await expect(page.getByTestId("ask-next").getByRole("heading")).toHaveText("“Which software do you use for enquiries today, and what does it do on its own?”");
  await expect(page.getByTestId("ask-next")).toContainText("They already use Jobber");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/likely-live.png` });

  // Step two: the gap is measured and the fix that fits it ranks first.
  await step();
  await expect(page.getByTestId("gap")).toContainText("Gap Found · Conversion");
  await expect(page.locator('[data-lever="conv"] [data-testid="board-value"]')).toHaveText("15%");
  // The call moved to the fix, so the panel did too, whatever was picked before.
  await expect(tab(page, "Fixes")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("offers").getByRole("listitem").first()).toContainText("Missed-Call Text Back");
  await expect(page.getByTestId("offers").getByRole("listitem").first()).toContainText("Fits The Gap");
  await expect(page.getByTestId("tried-beside")).toContainText("We paid an answering service");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/tried-fixes.png`, fullPage: true });
  await expect(page.getByTestId("money-question")).toContainText("What would fixing that be worth?");
  await expect(page.getByTestId("ask-next")).not.toContainText("Before They Say It");
  await expect(prospect.getByTestId("waiting")).toBeVisible();

  // The fix is being picked and nobody said who else decides, so that question comes first.
  const next = page.getByTestId("ask-next");
  await expect(next).toContainText("Ask Next · Who Else Decides");
  await expect(next.getByRole("heading")).toHaveText("“Besides you, who else has a say in a decision like this?”");
  await expect(next).toContainText("After that “If every missed call got a text in a minute, how many would book?”");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/who-else-ask.png` });

  // Their funnel: said back in one line, and the gap worked out from it. 300 a year unreached, a fifth won back, a quarter buy.
  await expect(page.getByTestId("restate")).toContainText("So about 50 a month, you get back to about 50%, and about 25% of those buy?");
  await expect(page.getByTestId("funnel")).toContainText("Show UpAsk");
  await expect(page.getByTestId("funnel-gap")).toContainText("About 25 a month never hear back. Say fixing it brings in about $7,500 a month, half of the realistic case.");
  // The table of cases is one press away.
  await allNumbers(page, async (panel) => {
    await expect(panel.getByTestId("funnel-gap").getByRole("row", { name: /^A Year/ })).toHaveText("A Year$90,000$180K$297K");
    await expect(panel.getByTestId("checks")).toContainText("Answered In Seconds · No");
    await expect(panel.getByTestId("checks")).toContainText("Saved In A CRM · Yes");
    await expect(panel.getByTestId("base").locator("li")).toHaveCount(1);
    await expect(panel.getByTestId("base")).toContainText("Past Customers630 to 1,300Est");
    await expect(panel.getByTestId("past-from")).toHaveText("Past customers: 14 years in business × the customers a year they said");
  });
  await expect(page.getByTestId("goal")).toContainText("Urgency: 8 out of 10");

  // Step three: the customers they already have show as their own rows.
  await step();
  await expect(page.getByTestId("decider")).toHaveText("Who Else Decidesbrother “My brother decides with me”");
  await expect(page.getByTestId("after-yes")).toHaveText("Before They Can StartContract review (their lawyer)");
  await expect(page.getByTestId("booked")).toHaveText("What Made Them Book“A friend told me to book”");
  await expect(next).not.toContainText("who else has a say");
  // 14 of the 30 booked minutes are left and no fix is picked.
  await expect(next).toContainText("Ask Next · Half The Time Is Gone");
  await expect(next.getByRole("heading")).toHaveText("“Would fixing that first be the right place to start?”");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/half-time.png` });
  await allNumbers(page, async (panel) => {
    await expect(panel.getByTestId("base").locator("li").nth(0)).toContainText("Customers Today80Said");
    await expect(panel.getByTestId("base").locator("li").nth(1)).toContainText("Stay Each Year90%Said");
    // Every number has its icon, in the colour of its kind.
    for (const list of ["board", "base", "capacity"]) {
      const rows = panel.getByTestId(list).locator("li");
      await expect(rows.locator("[data-icon] svg")).toHaveCount(await rows.count());
    }
    await expect(panel.getByTestId("capacity").locator("li").nth(0)).toContainText("Roofs A Week When Full5Said");
    await expect(panel.getByTestId("capacity").locator("li").nth(1)).toContainText("Roofs A Week Still Open2Said");
    await expect(panel).toContainText("The empty ones would bring in about $78,000 a month, before costs.");
    await expect(panel.getByTestId("work")).toContainText("Costs them $600 a week, $2,600 a month, $31,200 a year and $93,600 over three years. A tenth of a year is $3,120");
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/all-numbers.png` });
  });
  await tab(page, "Fixes").click();
  await expect(page.getByTestId("offers").getByRole("listitem").nth(1)).toContainText("What the work by hand costs them today");
  await expect(page.getByTestId("offers").getByRole("listitem").nth(1)).toContainText("$31,200/yr");
  expect(await page.locator("body").innerText()).not.toMatch(/losing/i);

  // What they keep of a sale is not said yet, so nothing weighs the price against their work.
  await expect(page.getByTestId("payoff")).toHaveCount(0);

  // The fix is agreed and no price is said: how the plan sounds is asked once, and the answer stays on the panel.
  await step();
  await expect(next).toContainText("Ask Next · Check Before The Price");
  await expect(next.getByRole("heading")).toHaveText("“Before we get to the price, how does this plan sound to you, out of 10?”");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/price-check-ask.png` });
  // $1,500 over a year against $3,600 kept from a roof; 25 of 50 enquiries never hear back and a quarter would buy.
  const textBack = page.getByTestId("offers").getByRole("listitem").filter({ hasText: "Missed-Call Text Back" });
  await expect(textBack.getByTestId("payoff")).toHaveText("Its first year is covered by less than 1 more customer a month.");
  await tab(page, "Fixes").click();
  await page.getByRole("button", { name: "All 3 Fixes" }).click();
  await expect(page.getByRole("dialog").getByTestId("payoff").first()).toHaveText("Its first year is covered by less than 1 more customer a month. About 25 enquiries a month are lost now. At their own rates, 6 of those would have bought.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByTestId("offers").getByRole("listitem").filter({ hasText: "Admin Automation" }).getByTestId("payoff")).toHaveCount(0);
  if (process.env.SHOTS_DIR) {
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/enough-work.png` });
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  await step();
  await expect(page.getByTestId("plan-sounds")).toHaveText("How The Plan Sounds7 out of 10 “Probably a seven”To make it a 10 “I want to know the crews will use it”");
  await expect(next).not.toContainText("Check Before The Price");
  if (process.env.SHOTS_DIR) {
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/price-check-answer.png` });
  }

  // Step four: they push back, and the one question to ask back takes the place of the next one.
  await step();
  const ask = page.getByTestId("ask-next");
  await expect(ask).toContainText("They Pushed Back · Wants To Think About It");
  await expect(ask).toContainText("Dana said: “Let me think about it”");
  await expect(ask.getByRole("heading")).toHaveText("“Of course. What do you want to think over: the price, the timing, or whether it will work for you?”");
  await expect(ask).toContainText("After that “Can we go through the plan on Thursday?”");
  // With an answer of the team's own saved for that kind, it shows in place of the standard one.
  const answer = (text: string | null) => fetch(`${process.env.PREPWON_E2E_API}/__answer`, { method: "POST", body: JSON.stringify(text ? { think: text } : {}) });
  await answer("What part is still open for you?");
  await expect(ask.getByRole("heading")).toHaveText("“What part is still open for you?”");
  await expect(ask).toContainText("Your team's answer");
  // The answer says nothing about what holds them back, so the second question shows, whoever's answer came first.
  await step();
  await expect(ask).toContainText("They Pushed Back · Wants To Think About It");
  await expect(ask).toContainText("Dana said: “I just need some time with it”");
  await expect(ask.getByRole("heading")).toHaveText("“If you had to say right now, are you leaning toward yes or no, and what is behind that?”");
  await expect(ask).not.toContainText("Your team's answer");
  await answer(null);
  if (process.env.SHOTS_DIR) {
    await ask.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/think-second.png` });
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await roomFits(page, "with everything said");

  // Sharing the numbers shows the prospect their own words, and nothing of the rep's.
  await page.getByRole("button", { name: "Show Them The Numbers" }).click();
  await expect(page.getByRole("button", { name: "Hide The Numbers" })).toHaveAttribute("aria-pressed", "true");
  await expect(prospect.getByTestId("said")).toContainText("50 A Month");
  await expect(prospect.getByTestId("said")).toContainText("We get back to about half");
  await expect(prospect.getByTestId("said")).toContainText("About fifty a month");
  await expect(prospect.getByTestId("said")).toContainText("Stay Each Year");
  await expect(prospect.getByTestId("work-total")).toHaveText("The work done by hand comes to $600 a week, or $31,200 a year.");
  await expect(prospect.getByTestId("gap")).toContainText("Calls during jobs go to voicemail");
  const seen = await prospect.locator("body").innerText();
  for (const hidden of ["Missed-Call Text Back", "/yr", "Est", "Ask Next", "$1,500", "Fixes", "Room For More Work", "Past Customers", "Pushed Back", "think", "Leads", "Worst", "realistic", "7,500", "Urgency", "Show Up", "CRM", "3,120", "Admin Automation", "brother", "Decides", "lawyer", "friend", "leak", "Real Example", "Jobber", "Before They Say It", "No Next Step", "Half The Time", "first year", "would have bought", "leaning", "need some time", "booked time", "out of 10", "seven", "crews will use it", "answering service", "Tried Before"]) expect(seen).not.toContain(hidden);

  for (const width of [360, 390, 768, 1440]) {
    for (const p of [page, prospect]) {
      await p.setViewportSize({ width, height: 900 });
      expect(await p.evaluate(noSideScroll), `${p.url()} at ${width}px`).toBe(true);
    }
    const shots = process.env.SHOTS_DIR;
    if (shots && (width === 390 || width === 1440)) {
      await page.screenshot({ path: `${shots}/live-room-${width}.png`, fullPage: true });
      await prospect.screenshot({ path: `${shots}/prospect-screen-${width}.png`, fullPage: true });
    }
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  // The example goes up beside the numbers, or on its own, when the rep chooses. The prospect tries it.
  await expect(prospect.getByTestId("better")).toHaveCount(0);
  await page.getByRole("button", { name: "Show Them The Example" }).click();
  await expect(page.getByTestId("prospect-sees")).toHaveText("Dana sees: The example and the numbers they said");
  await expect(prospect.getByRole("heading", { level: 2, name: "What Your Customer Could Get" })).toBeVisible();
  await page.getByRole("button", { name: "Hide The Numbers" }).click();
  await expect(prospect.getByTestId("said")).toHaveCount(0);
  const better = prospect.getByTestId("better");
  await expect(better.getByRole("heading", { level: 1 })).toHaveText("What Your Customer Could Get");
  await expect(better).toContainText("Example");
  await expect(better.getByTestId("better-before")).toHaveText("Today“Leave a message and we will call you back within one business day”From ridgeroofing.example");
  await expect(better.getByTestId("better-after")).toContainText("With Missed-Call Text Back");
  await expect(better.getByTestId("better-after")).toContainText("Hi, this is Ridge Roofing Co. Sorry we missed your call.");
  await better.getByRole("button", { name: "Tuesday at 11:00 AM" }).click();
  await expect(better.getByRole("status")).toHaveText("Thank you, that time is yours. See you then.");
  await expect(better.getByRole("status")).toHaveCSS("opacity", "1");
  await expect(better).not.toContainText(/[$€£]|price|estimate/i);
  for (const width of [360, 390, 768, 1440]) {
    await prospect.setViewportSize({ width, height: 900 });
    expect(await prospect.evaluate(noSideScroll), `the example at ${width}px`).toBe(true);
    if (process.env.SHOTS_DIR) await prospect.screenshot({ path: `${process.env.SHOTS_DIR}/better-screen-${width}.png`, fullPage: true });
  }
  await expect(page.getByTestId("prospect-sees")).toHaveText("Dana sees: The example");
  await page.getByRole("button", { name: "Hide The Example" }).click();
  await expect(prospect.getByTestId("waiting")).toBeVisible();
  await page.getByRole("button", { name: "Show Them The Numbers" }).click();
  await expect(prospect.getByTestId("said")).toBeVisible();

  // Step five: five minutes are left and no day is set.
  await step();
  await expect(ask).toContainText("Ask Next · No Next Step Yet");
  await expect(ask.getByRole("heading")).toHaveText("“Before we finish, which day can we pick this up again?”");
  await ask.scrollIntoViewIfNeeded();
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/no-next-step.png` });
  expect(await prospect.locator("body").innerText()).not.toMatch(/Next Step|pick this up/);
  await page.getByRole("button", { name: "Hide The Numbers" }).click();
  await expect(prospect.getByTestId("waiting")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a call with everything on it fits a laptop, and what has no room is one press away", async ({ page }) => {
  const errors: string[] = [];
  watch(page, errors);
  await signUp(page, `full-${Date.now()}@agency.example`, `Full Agency ${Date.now()}`);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/live/${FULL_CALL_ID}`);
  await expect(page.getByTestId("stream-status")).toHaveText("Live");
  for (const [width, height] of [[1920, 1080], [1440, 900], [1440, 780], [1366, 768], [1360, 765], [1366, 650], [1280, 720], [1280, 600]] as const) {
    await page.setViewportSize({ width, height });
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/full-${width}x${height}.png` });
    await roomFits(page, `at ${width}x${height}`);
  }
  for (const name of ["What They Said", "Numbers", "Fixes", "Transcript"] as const) {
    await tab(page, name).click();
    for (const [width, height] of [[1280, 600], [1440, 900]] as const) {
      await page.setViewportSize({ width, height });
      if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/full-${name.replaceAll(" ", "-")}-${width}.png` });
      await roomFits(page, `${name} at ${width}x${height}`);
    }
  }
  await expect(page.getByRole("region", { name: "Transcript" }).getByText("That was week 23."), "the newest line").toBeInViewport({ ratio: 1 });

  // Only what helps now shows beside the question, and each side panel holds all of it.
  const panel = page.getByRole("dialog");
  await tab(page, "Fixes").click();
  await expect(page.getByTestId("offers").getByRole("listitem")).toHaveCount(3);
  await page.getByRole("button", { name: "All 9 Fixes" }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(9);
  await page.keyboard.press("Escape");
  await tab(page, "Numbers").click();
  await page.getByRole("button", { name: "All Numbers" }).click();
  for (const part of ["funnel-gap", "base", "capacity", "work", "checks"]) await expect(panel.getByTestId(part)).toBeVisible();
  await expect(panel).toContainText("ten hours a week each");
  await page.keyboard.press("Escape");
  await tab(page, "What They Said").click();
  await page.getByRole("button", { name: /^All \d Notes$/ }).click();
  for (const part of ["booked", "example", "decider", "plan-sounds", "after-yes", "confirmed"]) await expect(panel.getByTestId(part)).toBeVisible();
  await page.keyboard.press("Escape");
  await tab(page, "Transcript").click();
  await page.getByRole("button", { name: "More Of The Transcript" }).click();
  await expect(panel).toContainText("That was week 1.");
  await page.keyboard.press("Escape");

  // Each tab has a picture and a colour of its own, picked or not, and all four stay in view.
  const tabsShown = async (at: string) => {
    const tabs = page.getByTestId("beside").getByRole("tab");
    await expect(tabs.locator("svg"), at).toHaveCount(4);
    expect(new Set(await tabs.evaluateAll((all) => all.map((t) => getComputedStyle(t).color))).size, `colours ${at}`).toBe(4);
    for (const t of await tabs.all()) await expect(t, at).toBeInViewport({ ratio: 1 });
    // Room to spare, because the same words come out a few pixels wider on another computer.
    const spare = await tabs.evaluateAll((all) => {
      const words = (t: Element) => {
        const range = document.createRange();
        range.selectNodeContents(t);
        const { paddingLeft, paddingRight } = getComputedStyle(t);
        return range.getBoundingClientRect().width + parseFloat(paddingLeft) + parseFloat(paddingRight);
      };
      return all.reduce((left, t) => left - words(t), all.at(-1)!.getBoundingClientRect().right - all[0]!.getBoundingClientRect().left);
    });
    expect(spare, `room to spare ${at}`).toBeGreaterThanOrEqual(12);
  };
  for (const [width, height] of [[1200, 700], [1280, 720], [1440, 900], [768, 900], [390, 844], [360, 844]] as const) {
    await page.setViewportSize({ width, height });
    await tabsShown(`at ${width}px`);
  }

  // On a phone the panel sits under the question.
  await tab(page, "Fixes").click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(noSideScroll)).toBe(true);
  await expect(tab(page, "Transcript"), "the last tab on a phone").toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId("offers").getByRole("listitem")).toHaveCount(3);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/full-390.png`, fullPage: true });
  await tab(page, "Numbers").click();
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(noSideScroll), `the numbers at ${width}px`).toBe(true);
    if (process.env.SHOTS_DIR) await page.getByTestId("beside").screenshot({ path: `${process.env.SHOTS_DIR}/full-numbers-${width}.png` });
  }
  expect(errors).toEqual([]);
});

test("before any fix can be weighed, the panel shows the numbers", async ({ page }) => {
  await signUp(page, `early-${Date.now()}@agency.example`, `Early Agency ${Date.now()}`);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/live/${EARLY_CALL_ID}`);
  await expect(page.getByTestId("stream-status")).toHaveText("Live");
  await expect(page.getByTestId("fixes")).toHaveCount(0);
  await expect(tab(page, "Numbers")).toHaveAttribute("aria-selected", "true");
  // Beside each number are their own words for it, or the question that gets it.
  await expect(page.locator('[data-lever="leads"]').getByTestId("board-words")).toHaveText("“about fifty a month”");
  await expect(page.locator('[data-lever="tx"]').getByTestId("board-words")).toHaveText("Ask “How many times does a customer buy from you in a year?”");
  // Other ways to ask stay out of the way until the rep wants one.
  await expect(page.getByText("Do people who bought a roof")).toHaveCount(0);
  await page.getByRole("button", { name: "Other Ways To Ask" }).click();
  await expect(page.getByText("Do people who bought a roof")).toBeVisible();
  await page.getByRole("button", { name: "Hide Other Ways To Ask" }).click();
  for (const [width, height] of [[1920, 1080], [1440, 900], [1360, 765], [1280, 600]] as const) {
    await page.setViewportSize({ width, height });
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/early-${width}x${height}.png` });
    await roomFits(page, `early at ${width}x${height}`);
  }
});

test("a wrong prospect link or an unknown call is a 404", async ({ page }) => {
  expect((await fetch(`${base()}/screen/org/${CALL_ID}?token=wrong`)).status).toBe(404);
  expect((await fetch(`${base()}/api/screen/org/${CALL_ID}?token=wrong`)).status).toBe(401);
  await signUp(page, `live404-${Date.now()}@agency.example`, `Live 404 Agency ${Date.now()}`);
  const res = await page.goto(`${base()}/app/live/nope`);
  expect(res?.status()).toBe(404);
  const api = await page.request.get(`${base()}/api/live/${CALL_ID}/view`);
  expect(api.status()).toBe(200);
  expect((await page.request.post(`${base()}/api/live/${CALL_ID}/view`)).status()).toBe(405);
});

test("a second call opens with what the last one heard", async ({ page }) => {
  const errors: string[] = [];
  watch(page, errors);
  await signUp(page, `second-${Date.now()}@agency.example`, `Second Agency ${Date.now()}`);
  await page.goto(`${base()}/app/live/${SECOND_CALL_ID}`);
  await expect(page.getByTestId("stream-status")).toHaveText("Live");
  const ask = page.getByTestId("ask-next");
  await expect(ask).toContainText("Go Over The Last Call");
  await expect(ask.getByRole("listitem")).toHaveText([
    "The Problem In Their Words“Last time I heard this: ‘We miss a lot of calls.’”",
    "The Numbers They Gave“These are the numbers I wrote down: 50 enquiries a month, an average sale of $12,000.”",
    "What Was Agreed“And this is what we agreed: Sam sends a plan with prices; Dana talks it over with her brother.”",
    "Ask What Changed“Is that still right, or has anything changed since then?”",
  ]);
  await expect(ask).not.toContainText("Have A Pen Ready");
  await page.setViewportSize({ width: 1366, height: 650 });
  await roomFits(page, "on a second call");
  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `second call at ${width}px`).toBe(true);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/recap-${width}.png` });
  }
  expect(errors).toEqual([]);
});

test("two calls live at once both show, and each opens its own room", async ({ page }) => {
  const company = `Team Live Agency ${Date.now()}`;
  await signUp(page, `team-live-${Date.now()}@agency.example`, company);
  await page.goto(`${base()}/app/live`);
  await expect(page.getByText("No Calls Live Right Now")).toBeVisible();
  await expect(page.getByRole("link", { name: "See How A Live Call Looks" })).toHaveAttribute("href", "/app/live/sample");

  // The sample fits a laptop too.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/live/sample`);
  expect(await page.evaluate(() => document.documentElement.scrollHeight), "the sample call").toBeLessThanOrEqual(900);
  await page.goto(`${base()}/app/live`);

  await seedLiveCalls(company, CALL_ID);
  await page.reload();
  const rows = page.getByRole("list", { name: "Live Calls" }).getByRole("link");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("Dana Ortiz");
  await expect(rows.nth(0)).toContainText("Live · 12 Min");
  await expect(rows.nth(0)).toHaveAttribute("href", `/app/live/${CALL_ID}`);
  await expect(rows.nth(1)).toContainText("Meeting On Zoom");
  await expect(rows.nth(1)).toContainText("sam@agency.example");
  await expect(rows.nth(1)).toContainText(/Starts In [78] Min/);
  await expect(rows.nth(1)).toHaveAttribute("href", "/app/live/kb-live");
  await expect(page.getByText("Sample", { exact: false })).toHaveCount(0);

  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `live list at ${width}px`).toBe(true);
    // No card is wider than the list, however long the rep's address is.
    const spill = await page.getByRole("list", { name: "Live Calls" }).evaluate((ul) => ul.scrollWidth - ul.clientWidth);
    expect(spill, `cards past the list at ${width}px`).toBeLessThanOrEqual(0);
    const shots = process.env.SHOTS_DIR;
    if (shots && (width === 390 || width === 1440)) await page.screenshot({ path: `${shots}/live-calls-${width}.png`, fullPage: true });
  }

  // Cards as big as what is in them, side by side and level, never one row across the page.
  // Both are read in one step: the page moves 8px a frame after its width passes 768px.
  const [first, second] = await rows.evaluateAll((all) => all.map((row) => row.getBoundingClientRect().toJSON() as DOMRect));
  expect(first.width).toBeLessThan(480);
  expect([second.y, second.height]).toEqual([first.y, first.height]);

  await rows.nth(0).click();
  await expect(page).toHaveURL(`${base()}/app/live/${CALL_ID}`);
  await expect(page.getByTestId("stream-status")).toHaveText("Live");
  await page.getByRole("link", { name: "← Back To Live Calls" }).click();
  await expect(page.locator("h1").first()).toHaveText("Live Calls");
});
