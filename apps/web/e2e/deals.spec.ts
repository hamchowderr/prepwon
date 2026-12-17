import { join } from "node:path";
import { openControlDb } from "@prepwon/db";
import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

/** A past booking with a finished report, as the server's booking workflow writes them. */
async function seedPastCall(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    const startsAt = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const payload = { prospectName: "Dana Ortiz", prospectEmail: "dana@ridgeroofing.example", website: "https://ridgeroofing.example" };
    await db.execute({
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, starts_at) VALUES ('bk1', ?, ?, ?, ?, ?)",
      args: [startsAt, JSON.stringify(payload), payload.prospectEmail, payload.website, startsAt],
    });
    const report = {
      version: 1,
      prospect: { name: "Dana Ortiz", email: payload.prospectEmail, website: payload.website },
      company: { name: "Ridge Roofing Co", domain: "ridgeroofing.example", description: null },
      industry: "Roofing",
      facts: [],
      notFound: [],
      problems: [],
      focus: { lever: "conv", name: "Conversion", gain: 41600, playbook: "Roofing", source: "Usual figures" },
      fixes: [],
      numbersToAsk: [],
      notes: [],
    };
    await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r1', 'bk1', 'ready', ?, ?, ?)", args: [JSON.stringify(report), startsAt, startsAt] });
  } finally {
    control.close();
  }
}

test("a call's outcome saved on its report shows on the Deals screen with its playbook", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const company = `Deals Agency ${Date.now()}`;
  await signUp(page, `owner-${Date.now()}@agency.example`, company);

  await page.goto(`${base()}/app/deals`);
  await expect(page.getByText("Sample", { exact: false }).first()).toBeVisible();
  await seedPastCall(company);

  await page.goto(`${base()}/app/report/bk1`);
  const form = page.getByRole("form", { name: "Call Outcome" });
  await form.getByText("Won", { exact: true }).click();
  await form.getByRole("button", { name: "Save Outcome" }).click();
  await expect(form.getByText("Say what closed it.")).toBeVisible();

  await form.getByLabel("What Closed It").fill("They saw the missed calls during jobs.");
  await form.getByLabel("Deal Value").fill("$4,500");
  await form.getByRole("button", { name: "Save Outcome" }).click();
  await expect(form.getByRole("status")).toHaveText(/Saved/);

  await page.goto(`${base()}/app/deals`);
  await expect(page.getByText("Sample", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Ridge Roofing Co")).toBeVisible();
  await expect(page.getByText("They saw the missed calls during jobs.")).toBeVisible();
  await expect(page.getByText("$4,500").first()).toBeVisible();
  const byPlaybook = page.getByRole("region").filter({ hasText: "Win Rate By Playbook" }).or(page.locator("section", { hasText: "Win Rate By Playbook" }));
  await expect(byPlaybook.first()).toContainText("Roofing");
  await expect(byPlaybook.first()).toContainText("100%");

  // Changing the outcome replaces it.
  await page.getByRole("link", { name: /Ridge Roofing Co/ }).click();
  await page.waitForURL(/\/app\/report\/bk1/);
  await expect(page.getByRole("form", { name: "Call Outcome" }).getByLabel("What Closed It")).toHaveValue("They saw the missed calls during jobs.");

  // Phones: nothing scrolls sideways.
  const shots = process.env.SHOTS_DIR;
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const path of ["/app/deals", "/app/report/bk1"]) {
      await page.goto(base() + path);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
      if (shots) await page.screenshot({ path: `${shots}/${path.split("/")[2]}-${width}.png`, fullPage: true });
    }
  }
  expect(errors).toEqual([]);
});
