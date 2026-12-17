import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openControlDb } from "@prepwon/db";
import { expect, type Page, test } from "@playwright/test";

const base = () => process.env.BASE_URL!;

async function codeFor(email: string): Promise<string> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    let text = "";
    try {
      text = readFileSync(process.env.PREPWON_TEST_MAILBOX!, "utf8");
    } catch {}
    const code = text.split("\n").filter(Boolean).map((l) => JSON.parse(l) as { email: string; code: string }).filter((m) => m.email === email).at(-1)?.code;
    if (code) return code;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No sign-in code for ${email}`);
}

async function signUp(page: Page, email: string, company: string) {
  const n = () => Math.floor(Math.random() * 254) + 1;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${n()}.${n()}.${n()}` });
  await page.goto(`${base()}/sign-in?website=agency.example`);
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await page.getByLabel("Sign-in code").fill(await codeFor(email));
  await page.waitForURL(/\/app\/setup/);
  await page.getByLabel("Company name").fill(company);
  await page.getByRole("button", { name: "Continue to Prepwon" }).click();
  await page.waitForURL(`${base()}/app`);
}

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

test("a booked call's report replaces the samples on Home, Report and Calls", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const company = `Report Agency ${Date.now()}`;
  await signUp(page, `owner-${Date.now()}@agency.example`, company);
  await expect(page.getByText("Sample", { exact: false }).first()).toBeVisible();
  await seedBooking(company);

  for (const path of ["/app", "/app/report", "/app/report/bk1"]) {
    expect((await page.goto(base() + path))?.status(), path).toBe(200);
    await expect(page.locator("h1").first()).toHaveText("Ridge Roofing Co");
    await expect(page.getByRole("heading", { name: "Likely Problems To Confirm" })).toBeVisible();
    await expect(page.getByText("When you are on a roof and the phone rings", { exact: false })).toBeVisible();
    await expect(page.getByText("Report Ready")).toBeVisible();
    await expect(page.getByText("Missed-Call Text Back")).toBeVisible();
    await expect(page.locator("main, #main").getByText("Sample", { exact: true })).toHaveCount(0);
  }
  // The sidebar lists the coming-up call.
  await expect(page.locator("[data-sidebar=sidebar]").getByText("Coming Up")).toBeVisible();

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
    for (const path of ["/app", "/app/calls"]) {
      await page.goto(base() + path);
      if (shots) await page.screenshot({ path: `${shots}/real-${path === "/app" ? "home" : "calls"}-${width}.png`, fullPage: true });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
  expect(errors.filter((e) => !/status of 404/.test(e))).toEqual([]);
});
