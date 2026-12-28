import { expect, type Page, test } from "@playwright/test";
import { base, seedPastCall, signUp, watch } from "./helpers";

const shot = async (page: Page, name: string, fullPage = false) => {
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/audit-${name}.png`, fullPage, animations: "disabled" });
};
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("the rep makes, changes and shares the lead leak audit, and the owner opens it", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  watch(page, errors);
  const company = `Audit Agency ${Date.now()}`;
  await signUp(page, `audit-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await page.setViewportSize({ width: 1440, height: 900 });

  // The owner of the agency sets what an audit costs, and how long that comes off the build.
  await page.goto(`${base()}/app/settings?tab=page`);
  await page.getByRole("button", { name: "Audit Fee: None" }).click();
  await page.getByRole("button", { name: "Save The Fee" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("Write the fee as a number, like 500.");
  await page.getByLabel("Fee", { exact: true }).fill("$500");
  await page.getByRole("button", { name: "Save The Fee" }).click();
  await expect(page.getByRole("button", { name: "Audit Fee: $500" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(900);
  await shot(page, "fee-1440");

  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("button", { name: "Make The Audit" }).click();
  await expect(page.getByText(/questions for the owner/)).toBeVisible();
  await expect(page.getByText("Only you can see the page until you share it.")).toBeVisible();

  const panel = page.getByRole("dialog", { name: "Change The Audit" });
  await page.getByRole("button", { name: "Change The Audit" }).click();
  await expect(panel.getByText("From the call: “Maybe three in ten turn into a job”")).toBeVisible();
  // A test without the owner's yes is refused.
  await panel.getByRole("combobox", { name: "Where The Call Counts Come From" }).click();
  await page.getByRole("option", { name: "A Test The Owner Agreed To" }).click();
  await panel.getByLabel("Tests Made").fill("5");
  await panel.getByLabel("Missed Calls").fill("3");
  await panel.getByRole("button", { name: "Save The Audit" }).click();
  await expect(panel.getByRole("alert")).toHaveText("A test counts only when the owner agreed to it on the call.");
  await panel.getByRole("combobox", { name: "Where The Call Counts Come From" }).click();
  await page.getByRole("option", { name: "The Owner's Phone Log" }).click();
  await panel.getByLabel("All Calls").fill("60");
  await panel.getByLabel("Missed Calls").fill("14");
  await panel.getByLabel("Slow Replies").fill("5");
  await panel.getByRole("switch", { name: "Some Services May Be Hard To Find On Google" }).click();
  await expect(panel.getByRole("alert")).toHaveCount(0);
  // The leak the fix was for is off the page, so another is picked.
  await expect(panel.getByRole("combobox", { name: "The Leak It Fixes" })).toHaveText("Picked When You Save");
  await shot(page, "panel-1440");
  await panel.getByRole("button", { name: "Save The Audit" }).click();
  await expect(panel).toHaveCount(0);
  for (const w of [360, 768, 1440]) {
    await page.setViewportSize({ width: w, height: 900 });
    expect(await sideways(page), `After The Call at ${w}px`).toBeLessThanOrEqual(0);
    await shot(page, `after-call-${w}`, true);
  }

  // Until it is shared, only the agency can open it.
  const draft = (await page.getByRole("link", { name: "See The Audit" }).getAttribute("href"))!;
  const link = draft.replace("&draft=1", "");
  expect((await page.request.get(link, { headers: { cookie: "" } })).status()).toBe(404);
  await page.getByRole("button", { name: "Share The Audit" }).click();
  await expect(page.getByRole("link", { name: "Open The Audit" })).toHaveAttribute("href", link);

  const owner = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  watch(owner, errors);
  await owner.goto(link);
  await expect(owner.getByRole("heading", { level: 1 })).toHaveText("Where Ridge Roofing Co Can Lose Enquiries");
  await expect(owner).toHaveTitle("Your Lead Leak Audit From Deals Agency");
  // The calls as a picture, and what winning some back is worth: 4 a week is 17 a month.
  await expect(owner.getByRole("img", { name: "60 calls in one week, 14 of them missed" })).toBeVisible();
  await expect(owner.getByText("17 × 30% × $12,000 = $61,200 a month")).toBeVisible();
  await owner.getByRole("slider").press("ArrowRight");
  await expect(owner.getByText("Win back 5 of the 14 missed calls")).toBeVisible();
  await expect(owner.getByText("22 × 30% × $12,000 = $79,200 a month")).toBeVisible();
  await expect(owner.getByRole("region", { name: "How You Compare" }).getByText("Slower than what Google counts as good.")).toBeVisible();
  // From the owner's own numbers: one amount. From an assumed share: a range.
  const answer = owner.getByRole("region", { name: "Getting An Answer" });
  await expect(answer.getByText("61 × 30% × $12,000 = $219,600 a month")).toBeVisible();
  await expect(answer.getByText("22 × 10% to 33% × 30% × $12,000 = $7,920 to $26,136 a month")).toBeVisible();
  await expect(owner.getByRole("region", { name: "Getting In Touch" }).getByText("“Book A Visit” answered 404 when we opened it.")).toBeVisible();
  await expect(owner.getByRole("region", { name: "What We Could Not Check" }).getByText(/“Get A Quote” did not open for our check/)).toBeVisible();
  const last = owner.getByRole("region", { name: "Fix This First" });
  await expect(last.getByText("Missed-Call Text Back")).toBeVisible();
  await expect(last.getByText("$1,500")).toBeVisible();
  await expect(last.getByText("At 5 missed calls won back a week, that work adds up to this price in week 1.")).toBeVisible();
  await expect(last.getByText("This audit costs $500. Go ahead with the build within 30 days and it comes off the price.")).toBeVisible();
  // Every finding has a label and a source; nothing the rep took off or keeps to themselves is here.
  const findings = owner.getByRole("main").getByRole("listitem").filter({ has: owner.getByRole("heading", { level: 3 }) });
  expect(await findings.filter({ hasText: "Source:" }).filter({ hasText: /Confirmed|Assumed|Ask The Owner/ }).count()).toBe(await findings.count());
  expect(await owner.content()).not.toMatch(/Rep only|Hard To Find On Google/);
  for (const w of [390, 768, 1440]) {
    await owner.setViewportSize({ width: w, height: 900 });
    expect(await sideways(owner), `the audit at ${w}px`).toBeLessThanOrEqual(0);
    // No empty column beside the findings: they start under their heading and reach the edge of the page's column.
    for (const name of ["Getting In Touch", "Getting An Answer", "Booking The Job"]) {
      const part = owner.getByRole("region", { name });
      const [whole, cards] = [(await part.boundingBox())!, await part.getByRole("listitem").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map(({ left, right }) => ({ left, right })))];
      expect(Math.min(...cards.map((c) => c.left)), `${name} at ${w}px`).toBeCloseTo(whole.x, 0);
      expect(Math.max(...cards.map((c) => c.right)), `${name} at ${w}px`).toBeCloseTo(whole.x + whole.width, 0);
    }
    await shot(owner, `page-${w}`, true);
  }

  // A change waits until the rep shares it.
  await page.getByRole("button", { name: "Change The Audit" }).click();
  await panel.getByRole("combobox", { name: "Service" }).click();
  await page.getByRole("option", { name: "Review Requests, $900" }).click();
  await panel.getByRole("button", { name: "Save The Audit" }).click();
  await expect(page.getByText("Your changes are not shared yet.")).toBeVisible();
  await owner.reload();
  await expect(last.getByText("$1,500")).toBeVisible();
  await page.getByRole("button", { name: "Share The Changes" }).click();
  await expect(page.getByRole("link", { name: "Open The Audit" })).toBeVisible();
  await owner.reload();
  await expect(last.getByText("$900")).toBeVisible();
  await owner.goto(link.replace(/token=.*/, "token=wrong"));
  await expect(owner.getByText(/404|could not be found/i).first()).toBeVisible();
  await owner.close();
  expect(errors).toEqual([]);
});

test("the owner's contact list joins the audit as counts, and the file goes nowhere", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const company = `List Agency ${Date.now()}`;
  await signUp(page, `list-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("button", { name: "Make The Audit" }).click();
  await page.getByRole("button", { name: "Change The Audit" }).click();
  const panel = page.getByRole("dialog", { name: "Change The Audit" });
  const file = panel.getByLabel("Contact List File");
  const list = panel.getByRole("region", { name: "The Owner's Contact List" });
  await file.setInputFiles({ name: "contacts.csv", mimeType: "text/csv", buffer: Buffer.from("Company,City\nRidge,Boise") });
  await expect(list.getByRole("alert")).toContainText("no email or phone column");

  // 40 old leads, 12 active and 25 past customers over two services, and 6 nobody can sort.
  const people = (n: number, tags: string) => Array.from({ length: n }, (_, i) => `Pat Doe${i},${tags.replace(/\W/g, "")}${i}@secret.example,555-01${10 + i}-0000,"${tags}",2025-01-15,2025-02-01`);
  const csv = ["Name,Email,Phone,Tags,Created,Last Contacted", ...people(28, "Roof Repair - Interested"), ...people(12, "Gutters - Interested"), ...people(12, "Roof Repair - Active"), ...people(25, "Gutters - Past"), ...people(6, "Newsletter")].join("\n");
  const sent: string[] = [];
  page.on("request", (r) => sent.push(r.postData() ?? ""));
  await file.setInputFiles({ name: "contacts.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(list.getByLabel("People Counted")).toHaveText("Interested40Active12Past25Unsorted6");
  await list.scrollIntoViewIfNeeded();
  await shot(page, "list-panel-1440");
  await panel.getByRole("button", { name: "Save The Audit" }).click();
  await expect(panel).toHaveCount(0);
  expect(sent.join("\n")).toContain('"people":83');
  expect(sent.join("\n")).not.toMatch(/Pat Doe|secret\.example|555-01/);

  await page.getByRole("button", { name: "Share The Audit" }).click();
  const link = (await page.getByRole("link", { name: "Open The Audit" }).getAttribute("href"))!;
  const owner = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await owner.goto(link);
  const who = owner.getByRole("region", { name: "Who Is In Your Contact List" });
  await expect(who.getByText("83 people, counted from your export.")).toBeVisible();
  await expect(who.getByRole("img", { name: "Roof Repair: 28 interested, 12 active, 0 past, 0 unsorted" })).toBeVisible();
  const book = owner.getByRole("region", { name: "Booking The Job" });
  await expect(book.getByText("40 people asked over 90 days ago, never bought and got no contact in the last 90 days.")).toBeVisible();
  await expect(book.getByText("25 people stopped being a customer", { exact: false })).toBeVisible();
  expect(await owner.content()).not.toMatch(/Pat Doe|secret\.example|555-01/);
  for (const w of [360, 768, 1440]) {
    await owner.setViewportSize({ width: w, height: 900 });
    expect(await sideways(owner), `the list at ${w}px`).toBeLessThanOrEqual(0);
    await who.scrollIntoViewIfNeeded();
    if (process.env.SHOTS_DIR) await who.screenshot({ path: `${process.env.SHOTS_DIR}/audit-list-${w}.png` });
  }
});
