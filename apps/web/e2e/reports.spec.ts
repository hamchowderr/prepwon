import { join } from "node:path";
import { openControlDb } from "@prepwon/db";
import { LEVER_INFO, likelyPushbacks, matchIndustry, NUMBER_QUESTIONS, pickQuestions, STAGE_INFO, TRIED_BEFORE, WHO_ELSE, worksheet } from "@prepwon/domain";
import { expect, test } from "@playwright/test";
import { BETTER } from "./api-stub";
import { base, seedBooking, seedCallsList, seedProspects, signUp, watch } from "./helpers";

/** Every field a report lists under The Business. */
const FIELDS = [
  "services", "target_customers", "location", "years_in_business", "how_customers_buy", "site_links", "site_speed", "search_rankings", "map_pack", "rating", "review_themes", "owner_replies",
  "tools_used", "google_ads", "prices_payment", "clear_next_step", "services_not_promoted", "reviews_on_site", "lead_tracking", "reply_speed", "profile_upkeep", "hiring",
];

/** Marks the booking cancelled, as the server does when the rep's calendar calls it off. */
async function cancelBooking(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    await db.execute({ sql: "UPDATE bookings SET cancelled_at = ? WHERE id = 'bk1'", args: [new Date().toISOString()] });
    await db.execute("UPDATE calls SET status = 'no_bot', note = 'The meeting was cancelled.' WHERE booking_id = 'bk1'");
  } finally {
    control.close();
  }
}

/** The report as two saved runs: an earlier one, and the one in use. */
async function addVersions(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    await db.execute("INSERT INTO report_versions SELECT 'v1', 'bk1', 'ready', json_set(content, '$.company.name', 'Ridge Roofing First Run'), '2026-12-20T17:00:00.000Z' FROM reports WHERE booking_id = 'bk1'");
    await db.execute("INSERT INTO report_versions SELECT 'v2', 'bk1', 'ready', content, '2026-12-21T17:00:00.000Z' FROM reports WHERE booking_id = 'bk1'");
    await db.execute("UPDATE reports SET version_id = 'v2' WHERE booking_id = 'bk1'");
  } finally {
    control.close();
  }
}

/** Moves the report's run on, as the server's booking workflow does. */
async function setRun(company: string, status: string, run: unknown) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    await db.execute({ sql: "UPDATE reports SET status = ?, run = ?, updated_at = ? WHERE booking_id = 'bk1'", args: [status, JSON.stringify(run), new Date().toISOString()] });
  } finally {
    control.close();
  }
}

test("a booked call's report replaces the samples on Home, Report and Calls", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const company = `Report Agency ${Date.now()}`;
  await signUp(page, `owner-${Date.now()}@agency.example`, company);
  await expect(page.getByRole("heading", { name: "Get Your First Report" })).toBeVisible();
  await seedBooking(company);

  // Home: the team's week on one screen, the call in Coming Up opening its report.
  await page.goto(`${base()}/app`);
  await expect(page.locator("h1").first()).toHaveText("This Week");
  const coming = page.getByRole("region", { name: "Coming Up" });
  await expect(coming.getByRole("link", { name: /Ridge Roofing Co/ })).toContainText("Report Ready");
  await expect(page.getByRole("link", { name: /Calls This Week/ })).toContainText("1");
  await expect(page.locator("main, #main").getByText("Sample", { exact: true })).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
  await coming.getByRole("link", { name: /Ridge Roofing Co/ }).click();
  await page.waitForURL(`${base()}/app/report/bk1`);

  for (const path of ["/app/report/bk1"]) {
    expect((await page.goto(base() + path))?.status(), path).toBe(200);
    await expect(page.locator("h1").first()).toHaveText("Ridge Roofing Co");
    await expect(page.getByRole("region", { name: "Questions To Ask" })).toBeVisible();
    await expect(page.locator("main, #main").getByText("Sample", { exact: true })).toHaveCount(0);
  }

  // Reports lists every report, with search.
  expect((await page.goto(`${base()}/app/report`))?.status()).toBe(200);
  await expect(page.locator("h1").first()).toHaveText("Reports");
  await expect(page.locator("#main").getByText("Sample", { exact: true })).toHaveCount(0);
  const row = page.locator("#main").getByRole("link", { name: /Ridge Roofing Co/ });
  await expect(row).toBeVisible();
  await page.getByRole("searchbox", { name: "Search Reports" }).fill("nothing like this");
  await expect(row).toHaveCount(0);
  await page.getByRole("searchbox", { name: "Search Reports" }).fill("ridge");
  await expect(row).toBeVisible();
  await row.click();
  await page.waitForURL(`${base()}/app/report/bk1`);

  // The whole report is on one page; the only other view is After The Call.
  await expect(page.locator("h1").first()).toHaveText("Ridge Roofing Co");
  await expect(page.getByRole("region", { name: "Questions To Ask" })).toBeVisible();
  await expect(page.getByRole("tab")).toHaveText(["Report", "After The Call"]);
  await expect(page.getByText("When you are on a roof and the phone rings", { exact: false })).toHaveCount(1);
  for (const name of ["Where To Look First", "Questions To Ask", "Numbers To Confirm"]) await expect(page.getByRole("region", { name })).toBeVisible();
  await expect(page.getByRole("region", { name: "Where To Look First" })).toContainText("Missed-Call Text Back");
  // Why to ask something, and where it was read, open under the question.
  const quote = page.getByRole("link", { name: /Leave a message and we will call you back/ });
  await expect(quote).toHaveCount(0);
  await page.getByRole("button", { name: /When you are on a roof and the phone rings/ }).click();
  // What was read opens where it was read, at the quoted words; the website opens the website.
  await expect(page.locator("#main").getByRole("link", { name: "ridgeroofing.example", exact: true })).toHaveAttribute("href", "https://ridgeroofing.example");
  await page.getByRole("button", { name: /^The Business/ }).click();
  const business = page.getByRole("dialog", { name: "The Business" });
  await expect(business).toContainText("Not Found, So AskTeam Size:");
  await expect(business.getByRole("link", { name: /Contact form only/ })).toHaveAttribute("href", "https://ridgeroofing.example/contact#:~:text=Leave%20a%20message");
  await page.keyboard.press("Escape");
  await expect(quote).toHaveAttribute("href", "https://ridgeroofing.example/contact#:~:text=Leave%20a%20message%20and,will%20call%20you%20back");
  await page.getByRole("tab", { name: "After The Call" }).click();
  await expect(page.getByRole("heading", { name: "Call Outcome", level: 2 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Questions To Ask" })).toHaveCount(0);
  await expect(page.locator("#main").getByText("Sample", { exact: true })).toHaveCount(0);
  // Upcoming calls live on Home and Calls, not in the sidebar.
  await expect(page.locator("[data-sidebar=sidebar]").getByText("Coming Up")).toHaveCount(0);

  await page.goto(`${base()}/app/calls`);
  await expect(page.locator("h1").first()).toHaveText("Calls");
  await page.locator("#main").getByRole("link", { name: /Ridge Roofing Co/ }).click();
  await page.waitForURL(`${base()}/app/report/bk1`);

  // The old address lands on the report; another org's booking is not found.
  await page.goto(`${base()}/app/brief`);
  await expect(page).toHaveURL(`${base()}/app/report`);
  expect((await page.goto(`${base()}/app/report/nope`))?.status()).toBe(404);

  // Phones: nothing scrolls sideways.
  const shots = process.env.SHOTS_DIR;
  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/app", "/app/calls", "/app/report", "/app/report/bk1"]) {
      await page.goto(base() + path);
      if (shots) await page.screenshot({ path: `${shots}/real-${path.replace(/\W+/g, "-")}-${width}.png`, fullPage: true });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
  // A report can be run again; the button fits a phone.
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Run Report Again" }).click();
  await page.waitForURL(`${base()}/app/report/bk1`);
  await expect(page.getByText("could not be started again")).toHaveCount(0);
  // Both tabs say what the run is doing, the page keeps up by itself, and the earlier report stays readable.
  const run = page.getByRole("region", { name: "Making This Report" });
  await expect(run.locator("[aria-current=step]")).toContainText("Reading Their Website And Google");
  await expect(page.getByRole("region", { name: "Questions To Ask" })).toBeVisible();
  await setRun(company, "researching", { was: "ready", step: "rankings" });
  await expect(run.locator("[aria-current=step]")).toContainText("Checking Google And Maps Rankings", { timeout: 15_000 });
  await page.getByRole("tab", { name: "After The Call" }).click();
  await expect(run).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/run-390.png` });
  await page.setViewportSize({ width: 1440, height: 800 });
  // The status is as wide as its words, not the page.
  expect((await run.boundingBox())!.width).toBeLessThan(1000);
  if (shots) await page.screenshot({ path: `${shots}/run-1440.png` });
  await setRun(company, "ready", { changes: { at: new Date().toISOString(), found: ["Hiring"], changed: ["Rating And Reviews"], gone: [] } });
  await expect(page.getByText("New: Hiring.")).toBeVisible({ timeout: 15_000 });
  await expect(run).toHaveCount(0);
  if (shots) await page.screenshot({ path: `${shots}/run-done-1440.png` });
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1440, height: 800 });

  // With two runs saved, the rep picks which one the call uses, and it stays picked.
  const more = page.getByRole("button", { name: "More", exact: true });
  await more.click();
  await expect(page.getByRole("menuitem", { name: "Run Report Again" })).toBeVisible();
  await expect(page.getByRole("menuitemradio")).toHaveCount(0);
  await addVersions(company);
  await page.goto(`${base()}/app/report/bk1`);
  await more.click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(2);
  await expect(page.getByRole("menuitemradio", { name: /Newest/ })).toHaveAttribute("aria-checked", "true");
  if (shots) await page.screenshot({ path: `${shots}/versions-1440.png` });
  await page.getByRole("menuitemradio").last().click();
  await expect(page.locator("h1").first()).toHaveText("Ridge Roofing First Run");
  await page.reload();
  await expect(page.locator("h1").first()).toHaveText("Ridge Roofing First Run");
  await more.click();
  await page.getByRole("menuitemradio", { name: /Newest/ }).click();
  await expect(page.locator("h1").first()).toHaveText("Ridge Roofing Co");

  // A cancelled call says so on its report.
  await cancelBooking(company);
  await page.goto(`${base()}/app/report/bk1`);
  await expect(page.getByText("Meeting Cancelled")).toBeVisible();
  await expect(page.getByRole("button", { name: "More", exact: true })).toHaveCount(0);
  expect(errors.filter((e) => !/status of 404/.test(e))).toEqual([]);
});

test("a report asks for the mix first, and marks the numbers nobody publishes", async ({ page }) => {
  const company = `Kinds Agency ${Date.now()}`;
  await signUp(page, `kinds-${Date.now()}@agency.example`, company);
  await seedBooking(company);
  const save = async (change: Record<string, unknown>) => {
    const data = process.env.PREPWON_E2E_DATA!;
    const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
    try {
      const org = (await control.listOrgs()).find((o) => o.name === company)!;
      const db = await control.openOrgDb(org.id);
      const row = (await db.execute("SELECT content FROM reports WHERE id = 'r1'")).rows[0]!;
      await db.execute({ sql: "UPDATE reports SET content = ? WHERE id = 'r1'", args: [JSON.stringify({ ...JSON.parse(String(row.content)), ...change })] });
    } finally {
      control.close();
    }
  };
  const shoot = async (name: string) => {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name} at ${width}px`).toBe(true);
      // No empty side: the report's panels reach the page's right padding.
      const [main, numbers] = [(await page.locator("#main").boundingBox())!, (await page.getByRole("region", { name: "Numbers To Confirm" }).boundingBox())!];
      expect(main.x + main.width - (numbers.x + numbers.width), `${name} right gap at ${width}px`).toBeLessThanOrEqual(32);
      if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${name}-${width}.png`, fullPage: true });
    }
  };

  // A report saved before there were kinds shows neither, and one with a yearly gain opens without it.
  await page.goto(`${base()}/app/report/bk1`);
  await expect(page.getByRole("region", { name: "Where To Look First" })).toContainText("Conversion");
  await expect(page.locator("#main")).not.toContainText(/41,600|a year\b/);
  await expect(page.getByText("Ask First", { exact: true })).toHaveCount(0);

  // Questions for the industry open the report, with the mix among them and not in a card of its own.
  const roofing = matchIndustry("roofing")!;
  await save({
    askFirst: "How does your work split between insurance claims, retail replacement and commercial roofing?",
    questions: pickQuestions(roofing, []),
    talk: { words: roofing.talk.words, putsOff: roofing.talk.putsOff },
  });
  await page.reload();
  const questions = page.getByRole("list", { name: "Questions To Ask" }).getByRole("listitem");
  // Five to open with, then the problem they left out.
  await expect(questions).toHaveCount(6);
  const open = (i: number) => questions.nth(i).getByRole("button").click();
  await open(5);
  await expect(questions.nth(5)).toContainText("From The Research");
  await expect(questions.nth(0)).toContainText("How does your work split between insurance claims");
  await open(1);
  await expect(questions.nth(1)).toContainText("Staff Or Capacity");
  await open(2);
  await expect(questions.nth(2)).toContainText("Usual In Their Industry");
  await page.getByRole("button", { name: /^How They Talk/ }).click();
  const talk = page.getByRole("dialog", { name: "How They Talk" });
  for (const name of ["Words They Use", "What Puts Them Off"]) await expect(talk.getByRole("region", { name })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(talk).toHaveCount(0);
  await shoot("report-questions");

  await save({ questions: undefined, talk: undefined, variant: null, askFirst: "How does your work split between insurance claims, retail replacement and commercial roofing?" });
  await page.reload();
  await page.getByRole("button", { name: /How does your work split/ }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Ask First" })).toContainText("How does your work split between insurance claims");
  await shoot("report-ask-first");

  await save({
    variant: "Commercial Roofing",
    askFirst: null,
    focus: { lever: "conv", name: "Conversion", gain: null, playbook: "Roofing", source: "Published figures" },
    numbersToAsk: [
      { lever: "leads", name: "Leads", question: "About how many enquiries do you get in a month?", usual: null },
      { lever: "sale", name: "Average Sale", question: "What is a typical job worth?", usual: 1525, usualSource: "https://figures.example/sales" },
      { lever: "margin", name: LEVER_INFO.margin.name, question: NUMBER_QUESTIONS.margin, usual: null },
    ],
  });
  await page.reload();
  await expect(page.getByText("Ask First", { exact: true })).toHaveCount(0);
  const numbers = page.getByRole("list", { name: "Numbers To Confirm" });
  await numbers.getByRole("button", { name: "Average Sale" }).click();
  await expect(page.getByRole("link", { name: /Usual \$1,525/ })).toHaveAttribute("href", "https://figures.example/sales");
  await numbers.getByRole("button", { name: "Leads" }).click();
  await expect(numbers.getByText("Nobody publishes a usual number.")).toBeVisible();
  await numbers.getByRole("button", { name: "Kept From Each Sale Before Overhead" }).click();
  const margin = numbers.getByRole("listitem").filter({ hasText: "Kept From Each Sale Before Overhead" });
  await expect(margin).toContainText("left after the labor and materials for that job?");
  await expect(margin).not.toContainText(/profit/i);
  await shoot("report-old-numbers");

  // Numbers to confirm: what is usual shows beside each, its page opens under it, and nothing says what they lose.
  await save({
    variant: "Installs And Replacements",
    focus: { lever: "conv", stage: "closed", name: STAGE_INFO.closed.name, from: "usual", playbook: "HVAC" },
    numbersToAsk: undefined,
    worksheet: worksheet({ playbookId: "hvac", kind: "install", facts: [{ field: "google_ads", value: "12 ads running", source: "https://ads.example/ridge" }] }),
  });
  await page.reload();
  const start = page.getByRole("region", { name: "Where To Look First" });
  await expect(start).toContainText("Turning Quotes Into Sales");
  await expect(start).toContainText(/One Enquiry\$2,820/);
  await expect(start).toContainText(/One Customer, First Year\$16,500/);
  await expect(numbers.getByRole("listitem")).toHaveCount(7);
  await expect(numbers.getByRole("button", { name: /^Book/ })).toContainText("38%");
  await numbers.getByRole("button", { name: /^Book/ }).click();
  await expect(numbers.getByText("how many book a visit", { exact: false })).toBeVisible();
  await expect(numbers.getByRole("link").first()).toHaveAttribute("href", /^https:/);
  await numbers.getByRole("button", { name: /^Enquiries/ }).click();
  await expect(numbers.getByText("12 ads running")).toBeVisible();
  await page.getByRole("button", { name: "3 More Numbers" }).click();
  await expect(page.getByRole("dialog", { name: "More Numbers" }).getByRole("listitem")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(page.locator("#main")).not.toContainText(/\b(losing|loses|lost|loss|missing out)\b|10% lift/i);
  await shoot("report-worksheet");

  // A report with everything the research can find: every fact and 8 problems still fits one desktop screen, the rest one click away.
  const problem = (i: number) => ({
    lever: (["conv", "leads", "tx", "sale"] as const)[i % 4]!,
    problem: `Part ${i + 1} of how enquiries are handled may leave some people waiting for a reply.`,
    quote: "Leave a message and we will call you back within one business day",
    source: "https://ridgeroofing.example/contact",
    ask: `When enquiry number ${i + 1} comes in while everyone is on a roof, what happens next?`,
    basis: i % 3 ? "business" : "industry",
  });
  const problems = Array.from({ length: 8 }, (_, i) => problem(i));
  await save({
    problems,
    questions: pickQuestions(roofing, problems as Parameters<typeof pickQuestions>[1]),
    whoElse: WHO_ELSE,
    tried: TRIED_BEFORE,
    better: BETTER,
    pushbacks: likelyPushbacks([{ field: "tools_used", label: "Tools", value: ["Jobber", "Mailchimp"], source: null, quote: null }], roofing.talk.putsOff),
    talk: { words: roofing.talk.words, putsOff: roofing.talk.putsOff },
    numbersToAsk: undefined,
    worksheet: worksheet({ playbookId: "roofing", kind: null }),
    facts: FIELDS.map((field, i) => ({ field, label: `Fact ${i + 1}`, value: "Repairs, full replacements and storm damage work for homes across the county, seven days a week", source: "https://ridgeroofing.example/services", quote: null })),
    notFound: ["Payment Plans"],
    openQuestions: [{ field: "prices_payment", label: "Payment Plans", question: "Can customers pay over time?", checked: null }],
  });
  await page.reload();
  await shoot("report-full");
  await page.getByRole("button", { name: /^Likely Pushback/ }).click();
  const likely = page.getByRole("dialog", { name: "Likely Pushback" }).getByRole("listitem");
  await expect(likely).toHaveCount(3);
  await expect(likely.nth(0)).toHaveText("Says Their CRM Does ItThey already use Jobber and Mailchimp, and may say a tool they have does it.Ask early: “Which software do you use for enquiries today, and what does it do on its own?”");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/likely-report.png`, animations: "disabled" });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The example to show on the call opens beside the page, as the prospect will see it.
  await page.getByRole("button", { name: "See The Example To Show" }).click();
  const example = page.getByRole("dialog", { name: "Example To Show" });
  await expect(example.getByTestId("better-before")).toContainText("Leave a message and we will call you back within one business day");
  await expect(example.getByTestId("better-after")).toContainText("Hi, this is Ridge Roofing Co. Sorry we missed your call.");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/better-report.png`, animations: "disabled" });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight), "a full report's height at 1440px").toBeLessThanOrEqual(900);
  // Who else decides is on the page, not behind the rest.
  await questions.nth(3).getByRole("button").click();
  await expect(questions.nth(3)).toContainText(WHO_ELSE.ask);
  await expect(questions.nth(3)).toContainText("Who Decides");
  await questions.nth(3).getByRole("button").click();
  await expect(questions.nth(4)).toContainText(TRIED_BEFORE.ask);
  const last = page.getByText("When enquiry number 8 comes in", { exact: false });
  await expect(last).toHaveCount(0);
  await page.getByRole("button", { name: "7 More Questions" }).click();
  await expect(last).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(last).toHaveCount(0);
  // Every fact sits in its category's box, the same five whatever the industry, beside a page that keeps its height.
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const height = () => page.evaluate(() => document.documentElement.scrollHeight);
    const before = await height();
    await page.getByRole("button", { name: /^The Business/ }).click();
    const panel = page.getByRole("dialog", { name: "The Business" });
    await expect(panel.getByRole("heading", { level: 3 })).toHaveText(["The Company", "Getting Found", "Website And Booking", "Reviews", "Tools And Follow-Up"]);
    const website = panel.getByRole("region", { name: "Website And Booking" });
    await expect(website.getByText(`Fact ${FIELDS.indexOf("prices_payment") + 1}:`)).toBeVisible();
    await expect(website.getByRole("link")).toHaveCount(5);
    await expect(website.getByText("Payment Plans: Can customers pay over time?")).toBeVisible();
    await expect.poll(async () => { const b = (await panel.boundingBox())!; return Math.round(b.x + b.width); }).toBe(width - 12);
    expect(await height()).toBe(before);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/business-panel-${width}.png` });
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
  }
});

test("reports show as even cards, a screen at a time, coming up apart from past", async ({ page }) => {
  const company = `Cards Agency ${Date.now()}`;
  await signUp(page, `cards-${Date.now()}@agency.example`, company);
  await seedBooking(company);
  await seedProspects(company, 7);
  await seedCallsList(company);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/report`);
  const which = page.getByRole("group", { name: "Which Reports" });
  // bk1, seven finished, one being written, and two calls with no report.
  await expect(which.getByRole("button", { name: /Coming Up/ })).toHaveText("Coming Up11");
  const cards = page.getByRole("list", { name: "Coming Up Reports" }).getByRole("listitem");
  await expect(cards).toHaveCount(6);
  const first = cards.filter({ hasText: "Ridge Roofing Co" });
  await expect(first).toContainText("Start WithConversionMissed-Call Text Back");
  await expect(first).toContainText("When you are on a roof and the phone rings");
  await expect(page.getByText("Report Ready")).toHaveCount(0);

  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const boxes = await cards.evaluateAll((all) => all.map((c) => c.getBoundingClientRect()).map((b) => `${Math.round(b.width)}x${Math.round(b.height)}`));
    expect(new Set(boxes).size, `one card size at ${width}px`).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(width);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/reports-${width}.png`, fullPage: true });
  }
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), "a page of reports fits a desktop screen").toBeLessThanOrEqual(0);

  await page.getByRole("link", { name: "Next Page" }).click();
  await expect(cards).toHaveCount(5);
  await expect(cards.filter({ hasText: "Being Written" })).toHaveCount(1);
  // Changing the group or the search starts from the first page.
  await which.getByRole("button", { name: /Past/ }).click();
  await expect(page).not.toHaveURL(/page=/);
  const past = page.getByRole("list", { name: "Past Reports" }).getByRole("listitem");
  await expect(past).toHaveCount(2);
  await expect(past.filter({ hasText: "Sam Reyes" })).toContainText("Meeting Cancelled");
  await expect(past.filter({ hasText: "Lee Park" })).toContainText("No Outcome Yet");
  await page.getByRole("searchbox", { name: "Search Reports" }).fill("lee");
  await expect(past).toHaveCount(1);
  await expect(which.getByRole("button", { name: /Coming Up/ })).toHaveText("Coming Up0");
});

/** The booking as a calendar guest with a personal email leaves it: no website, and a report with nothing researched. */
async function forgetWebsite(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    await db.execute("UPDATE bookings SET prospect_website = NULL, prospect_email = 'dana.roofs@gmail.com', payload = json_set(payload, '$.website', '') WHERE id = 'bk1'");
    await db.execute("UPDATE reports SET status = 'incomplete', content = json_set(content, '$.facts', json('[]'), '$.problems', json('[]'), '$.company.name', '') WHERE booking_id = 'bk1'");
  } finally {
    control.close();
  }
}

test("a guest with a personal email gets a report once the rep adds their website", async ({ page }) => {
  const errors: string[] = [];
  watch(page, errors);
  const company = `Website Agency ${Date.now()}`;
  await signUp(page, `website-${Date.now()}@agency.example`, company);
  await seedBooking(company);
  await page.goto(`${base()}/app/report/bk1`);
  const field = page.getByLabel("Business Website");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // A report that has its website does not ask for one.
  await expect(field).toHaveCount(0);

  await forgetWebsite(company);
  await page.reload();
  await expect(page.getByText("The guest booked with a personal email. Add their website to fill in this report.")).toBeVisible();
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `at ${width}`).toBe(0);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/website-${width}.png` });
  }

  await field.fill("ridgeroofng.example");
  await page.getByRole("button", { name: "Research This Business" }).click();
  await expect(page.getByText("There is no website at that address. Check the spelling.")).toBeVisible();
  await expect(field).toHaveValue("ridgeroofng.example");
  await expect(page.getByText("Report Incomplete")).toBeVisible();

  await field.fill("ridgeroofing.example");
  await page.getByRole("button", { name: "Research This Business" }).click();
  await expect(page.getByText("Researching", { exact: true })).toBeVisible();
  await expect(field).toHaveCount(0);
  await expect(page.getByRole("link", { name: "ridgeroofing.example" }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("the rep notes a confirmation call on the report, and its questions leave the page", async ({ page }) => {
  const errors: string[] = [];
  watch(page, errors);
  const company = `Confirm Agency ${Date.now()}`;
  await signUp(page, `confirm-${Date.now()}@agency.example`, company);
  await seedBooking(company);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/report/bk1`);
  const tile = page.getByRole("button", { name: /^Confirmation Call/ });
  await expect(tile).toContainText("Ten minutes by phone before the meeting");
  await tile.click();
  const plan = page.getByRole("dialog", { name: "Confirmation Call" });
  await expect(plan.getByRole("list", { name: "Confirmation Call" }).getByRole("listitem")).toHaveCount(4);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/confirm-plan-1440.png` });

  const count = plan.getByLabel("How Many Enquiries They Get: Count");
  await count.fill("lots");
  await plan.getByRole("button", { name: "Save The Answers" }).click();
  await expect(plan.getByRole("alert")).toHaveText("Give the enquiries as a whole number, like 40.");
  await count.fill("40");
  // An answer ticks its own box.
  await expect(plan.getByRole("checkbox", { name: "How Many Enquiries They Get" })).toBeChecked();
  await plan.getByLabel("Why They Booked: Answer").fill("Two leaks went unanswered last week");
  await plan.getByRole("checkbox", { name: "The Invite Arrived" }).check();
  await plan.getByRole("button", { name: "Save The Answers" }).click();
  await expect(plan.getByRole("status")).toHaveText("Saved. These show on the live call.");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/confirm-saved-1440.png` });

  await page.reload();
  await expect(tile).toContainText("3 of 4 confirmed");
  await expect(page.getByRole("list", { name: "Numbers To Confirm" }).getByRole("button", { name: /^(Leads|Enquiries)/ })).toHaveCount(0);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/confirm-report-1440.png` });
  await page.setViewportSize({ width: 360, height: 800 });
  await tile.click();
  await expect(plan.getByLabel("Why They Booked: Answer")).toHaveValue("Two leaks went unanswered last week");
  await expect(plan.getByRole("checkbox", { name: "Who Decides" })).not.toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/confirm-plan-360.png` });
  expect(errors).toEqual([]);
});

/** What bk1's prospect wrote on the booking form, and whether its report is written yet. */
async function wroteOnForm(company: string, answers: { question: string; answer: string }[], report = true) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    await db.execute({ sql: "UPDATE bookings SET form_answers = ? WHERE id = 'bk1'", args: [JSON.stringify(answers)] });
    if (!report) await db.execute("DELETE FROM reports WHERE booking_id = 'bk1'");
  } finally {
    control.close();
  }
}

test("the report shows what the prospect wrote on the booking form, word for word", async ({ page }) => {
  const errors: string[] = [];
  watch(page, errors);
  const company = `Form Agency ${Date.now()}`;
  await signUp(page, `form-${Date.now()}@agency.example`, company);
  await seedBooking(company);
  await page.goto(`${base()}/app/report/bk1`);
  await expect(page.getByRole("button", { name: /^Confirmation Call/ })).toBeVisible();
  await expect(page.getByText("What They Wrote")).toHaveCount(0);

  const answers = [
    { question: "What do you need help with?", answer: "We miss calls when we are on a roof.\n\nQuotes take about a week, <b>sometimes</b> two." },
    { question: "Where can we read about you?", answer: `https://ridgeroofing.example/${"about-our-crew-".repeat(12)}` },
  ];
  await wroteOnForm(company, answers);
  const tile = page.getByRole("button", { name: /^What They Wrote/ });
  const panel = page.getByRole("dialog", { name: "What They Wrote" });
  for (const width of [1440, 390, 360]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 800 });
    await page.goto(`${base()}/app/report/bk1`);
    await expect(tile).toContainText("We miss calls when we are on a roof.");
    const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await sideways(), `report at ${width}px`).toBeLessThanOrEqual(0);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/wrote-report-${width}.png` });
    await tile.click();
    await expect(panel.getByRole("term")).toHaveText(answers.map((a) => a.question));
    expect(await panel.getByRole("definition").allInnerTexts()).toEqual(answers.map((a) => a.answer));
    expect(await sideways(), `answers at ${width}px`).toBeLessThanOrEqual(0);
    // A long link breaks inside the panel instead of being cut.
    expect(await panel.getByRole("definition").last().evaluate((el) => el.scrollWidth - el.clientWidth), `long answer at ${width}px`).toBeLessThanOrEqual(0);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/wrote-panel-${width}.png`, animations: "disabled" });
  }

  // They are there before the report is.
  await wroteOnForm(company, answers, false);
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("tab", { name: "Report", exact: true }).click();
  await tile.click();
  await expect(panel.getByRole("definition").first()).toContainText("We miss calls");
  expect(errors).toEqual([]);
});
