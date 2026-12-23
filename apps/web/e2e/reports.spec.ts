import { join } from "node:path";
import { openControlDb } from "@prepwon/db";
import { BASE_INFO, LEVER_INFO, matchIndustry, NUMBER_KEYS, NUMBER_QUESTIONS, pickQuestions } from "@prepwon/domain";
import { expect, test } from "@playwright/test";
import { base, seedBooking, signUp } from "./helpers";

/** Marks the booking cancelled, as the server does when the booking tool or the rep's calendar calls it off. */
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
    await expect(page.getByText("Report Ready")).toBeVisible();
    await expect(page.locator("main, #main").getByText("Sample", { exact: true })).toHaveCount(0);
  }

  // Report lists every report, with search and a status filter.
  expect((await page.goto(`${base()}/app/report`))?.status()).toBe(200);
  await expect(page.locator("h1").first()).toHaveText("Reports");
  await expect(page.locator("#main").getByText("Sample", { exact: true })).toHaveCount(0);
  const row = page.locator("#main").getByRole("link", { name: /Ridge Roofing Co/ });
  await expect(row).toBeVisible();
  await page.getByRole("searchbox", { name: "Search Reports" }).fill("nothing like this");
  await expect(row).toHaveCount(0);
  await page.getByRole("searchbox", { name: "Search Reports" }).fill("ridge");
  await expect(row).toBeVisible();
  // One report has one status, so there is no status filter to pick from.
  await expect(page.getByRole("group", { name: "Report status" })).toHaveCount(0);
  await row.click();
  await page.waitForURL(`${base()}/app/report/bk1`);

  // The whole report is on one page; the only other view is After The Call.
  await expect(page.locator("h1").first()).toHaveText("Ridge Roofing Co");
  await expect(page.getByText("Report Ready")).toBeVisible();
  await expect(page.getByRole("tab")).toHaveText(["Report", "After The Call"]);
  await expect(page.getByText("When you are on a roof and the phone rings", { exact: false })).toHaveCount(1);
  for (const name of ["Where To Start", "Questions To Ask", "Numbers To Ask For", "The Business"]) await expect(page.getByRole("region", { name })).toBeVisible();
  await expect(page.getByRole("region", { name: "Where To Start" })).toContainText("Missed-Call Text Back");
  await expect(page.getByRole("region", { name: "The Business" })).toContainText("Not Found: Team Size");
  await page.getByRole("tab", { name: "After The Call" }).click();
  await expect(page.getByRole("form", { name: "Call Outcome" })).toBeVisible();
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
  await page.getByRole("button", { name: "Run Report Again" }).click();
  await page.waitForURL(`${base()}/app/report/bk1`);
  await expect(page.getByText("could not be started again")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1440, height: 800 });

  // A cancelled call says so on its report.
  await cancelBooking(company);
  await page.goto(`${base()}/app/report/bk1`);
  await expect(page.getByText("Meeting Cancelled")).toBeVisible();
  await expect(page.getByRole("button", { name: "Run Report Again" })).toHaveCount(0);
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
      const [main, business] = [(await page.locator("#main").boundingBox())!, (await page.getByRole("region", { name: "The Business" }).boundingBox())!];
      expect(main.x + main.width - (business.x + business.width), `${name} right gap at ${width}px`).toBeLessThanOrEqual(32);
      if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${name}-${width}.png`, fullPage: true });
    }
  };

  // A report saved before there were kinds shows neither.
  await page.goto(`${base()}/app/report/bk1`);
  await expect(page.getByText("a 10% lift here adds about $41,600 a year")).toBeVisible();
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
  await expect(questions.nth(5)).toContainText("From The Research");
  await expect(questions.nth(0)).toContainText("How does your work split between insurance claims");
  await expect(questions.nth(1)).toContainText("Staff Or Capacity");
  await expect(questions.nth(2)).toContainText("Usual In Their Industry");
  await expect(page.getByText("Words They Use")).toBeVisible();
  await expect(page.getByText("What Puts Them Off")).toBeVisible();
  await shoot("report-questions");

  await save({ questions: undefined, talk: undefined, variant: null, askFirst: "How does your work split between insurance claims, retail replacement and commercial roofing?" });
  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: "Ask First" })).toContainText("How does your work split between insurance claims");
  await shoot("report-ask-first");

  await save({
    variant: "Commercial Roofing",
    askFirst: null,
    focus: { lever: "conv", name: "Conversion", gain: null, playbook: "Roofing", source: "Published figures" },
    numbersToAsk: [
      { lever: "leads", name: "Leads", question: "About how many enquiries do you get in a month?", usual: null },
      { lever: "sale", name: "Average Sale", question: "What is a typical job worth?", usual: 1525 },
      { lever: "margin", name: LEVER_INFO.margin.name, question: NUMBER_QUESTIONS.margin, usual: null },
    ],
  });
  await page.reload();
  await expect(page.getByText("Ask First", { exact: true })).toHaveCount(0);
  await expect(page.getByText("From your Roofing playbook, Commercial Roofing. Some usual numbers are not published")).toBeVisible();
  await expect(page.getByText("Usual $1,525")).toBeVisible();
  await expect(page.getByText("Ask", { exact: true })).toHaveCount(2);
  const margin = page.getByRole("listitem").filter({ hasText: "Kept From Each Sale Before Overhead" });
  await expect(margin).toContainText("left after the labor and materials for that job?");
  await expect(margin).not.toContainText(/profit/i);
  await shoot("report-kind");

  // A report with everything the research can find: 21 facts and 8 problems fits two screens, the rest one click away.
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
    talk: { words: roofing.talk.words, putsOff: roofing.talk.putsOff },
    numbersToAsk: NUMBER_KEYS.map((lever) => ({ lever, name: { ...LEVER_INFO, ...BASE_INFO }[lever].name, question: NUMBER_QUESTIONS[lever], usual: null })),
    facts: Array.from({ length: 21 }, (_, i) => ({ field: `f${i}`, label: `Fact ${i + 1}`, value: "Repairs, full replacements and storm damage work for homes across the county, seven days a week", source: "https://ridgeroofing.example/services", quote: null })),
  });
  await page.reload();
  await shoot("report-full");
  expect(await page.evaluate(() => document.documentElement.scrollHeight), "a full report's height at 1440px").toBeLessThanOrEqual(1800);
  const last = page.getByText("When enquiry number 8 comes in", { exact: false });
  await expect(last).toBeHidden();
  await page.getByText("5 More Questions").click();
  await expect(last).toBeVisible();
  await expect(page.getByText("Fact 21")).toBeHidden();
  await page.getByText("12 More Facts").click();
  await expect(page.getByText("Fact 21")).toBeVisible();
});
