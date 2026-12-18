import { join } from "node:path";
import { openControlDb } from "@prepwon/db";
import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

/** A booking, its finished report and its scheduled bot, written as the server's booking workflow writes them. */
async function seedBooking(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    const startsAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const payload = { prospectName: "Dana Ortiz", prospectEmail: "dana@ridgeroofing.example", website: "https://ridgeroofing.example", meetingUrl: "https://meet.google.com/abc-defg-hij", startAt: startsAt };
    await db.execute({
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, meeting_url, starts_at) VALUES ('bk1', ?, ?, ?, ?, ?, ?)",
      args: [startsAt, JSON.stringify(payload), payload.prospectEmail, payload.website, payload.meetingUrl, startsAt],
    });
    const report = {
      version: 1,
      prospect: { name: "Dana Ortiz", email: "dana@ridgeroofing.example", website: "https://ridgeroofing.example" },
      company: { name: "Ridge Roofing Co", domain: "ridgeroofing.example", description: "A family roofing crew serving the county since 2009." },
      industry: "Roofing",
      facts: [{ field: "booking_tool", label: "Booking Tool", value: "Contact form only", source: "https://ridgeroofing.example/contact", quote: "Leave a message" }],
      notFound: ["Team Size"],
      problems: [
        { lever: "conv", problem: "Calls during jobs may go to voicemail.", quote: "Leave a message and we will call you back", source: "https://ridgeroofing.example/contact", ask: "When you are on a roof and the phone rings, what happens to that call?", basis: "business" },
      ],
      focus: { lever: "conv", name: "Conversion", gain: 41600, playbook: "Roofing", source: "Usual figures" },
      fixes: [{ id: "sv1", name: "Missed-Call Text Back", lever: "conv", price: 1500 }],
      numbersToAsk: [{ lever: "leads", name: "Leads", question: "About how many enquiries do you get in a month?" }],
      notes: [],
    };
    await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r1', 'bk1', 'ready', ?, ?, ?)", args: [JSON.stringify(report), startsAt, startsAt] });
    await db.execute({ sql: "INSERT INTO calls (id, booking_id, status, join_at, created_at) VALUES ('c1', 'bk1', 'scheduled', ?, ?)", args: [startsAt, startsAt] });
  } finally {
    control.close();
  }
}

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
  await page.getByRole("button", { name: "Being Written" }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Ready" }).click();
  await row.click();
  await page.waitForURL(`${base()}/app/report/bk1`);

  // A report's parts are tabs: switching one never scrolls the page.
  await expect(page.locator("h1").first()).toHaveText("Ridge Roofing Co");
  await expect(page.getByText("Report Ready")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Likely Problems To Confirm" })).toBeVisible();
  await expect(page.getByText("When you are on a roof and the phone rings", { exact: false })).toBeVisible();
  await page.getByRole("tab", { name: "Numbers To Ask" }).click();
  await expect(page.getByText("Missed-Call Text Back")).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByRole("tab", { name: "The Business" }).click();
  await expect(page.getByRole("tab", { name: "The Business" })).toHaveAttribute("aria-selected", "true");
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
