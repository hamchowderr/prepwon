import { expect, test } from "@playwright/test";
import { base, seedMissedCall, seedPastCall, seedPushbacks, seedReasons, signUp } from "./helpers";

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
  await page.getByRole("button", { name: "Record The Outcome" }).click();
  await page.getByRole("form", { name: "Call Outcome" }).getByText("Won", { exact: true }).click();
  await form.getByRole("button", { name: "Save Outcome" }).click();
  await expect(form.getByText("Say what closed it.")).toBeVisible();

  await form.getByLabel("What Closed It").fill("They saw the missed calls during jobs.");
  await form.getByLabel("Deal Value").fill("$4,500");
  await form.getByLabel("Monthly Value").fill("497");
  await form.getByRole("button", { name: "Save Outcome" }).click();
  // Saved, the card is a summary, and the form is a press away.
  await expect(form).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Saved. It shows on the Deals screen." })).toBeVisible();
  const card = page.locator("section", { has: page.getByRole("heading", { name: "Call Outcome", level: 2 }) });
  await expect(card).toContainText("They saw the missed calls during jobs.");
  await expect(card).toContainText("$4,500 + $497/mo");
  // Closing the panel by mistake loses nothing, and the card says so.
  await card.getByRole("button", { name: "Change Outcome" }).click();
  await form.getByRole("textbox", { name: "Next Step" }).fill("Send the first invoice");
  await page.keyboard.press("Escape");
  await expect(card).toContainText("This outcome is not saved yet.");
  await card.getByRole("button", { name: "Finish The Outcome" }).click();
  await expect(form.getByRole("textbox", { name: "Next Step" })).toHaveValue("Send the first invoice");
  await form.getByRole("button", { name: "Save Outcome" }).click();
  await expect(card).toContainText("Send the first invoice");

  await page.goto(`${base()}/app/deals`);
  await expect(page.getByText("Sample", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Ridge Roofing Co")).toBeVisible();
  await expect(page.getByText("They saw the missed calls during jobs.")).toBeVisible();
  await expect(page.getByText("$4,500 + $497/mo").first()).toBeVisible();
  const byPlaybook = page.getByRole("region").filter({ hasText: "Win Rate By Playbook" }).or(page.locator("section", { hasText: "Win Rate By Playbook" }));
  await expect(byPlaybook.first()).toContainText("Roofing");
  await expect(byPlaybook.first()).toContainText("100%");

  // Changing the outcome replaces it.
  await page.getByRole("link", { name: /Ridge Roofing Co/ }).click();
  await page.waitForURL(/\/app\/report\/bk1/);
  await page.getByRole("button", { name: "Change Outcome" }).click();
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

test("a call nobody came to is suggested as a no-show, and counts as booked but not lost", async ({ page }) => {
  test.setTimeout(90_000);
  const company = `No-Show Agency ${Date.now()}`;
  await signUp(page, `no-show-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await seedMissedCall(company);
  await page.goto(`${base()}/app/report/bk1`);
  const card = page.locator("section", { has: page.getByRole("heading", { name: "Call Outcome", level: 2 }) });
  await expect(card).toContainText("Only your side joined this call.");
  await expect(card.getByRole("button").first()).toHaveText("They Didn't Show");
  if (process.env.SHOTS_DIR) await card.screenshot({ path: `${process.env.SHOTS_DIR}/missed-card.png` });
  await card.getByRole("button", { name: "They Didn't Show" }).click();
  const form = page.getByRole("form", { name: "Call Outcome" });
  await expect(form.getByLabel("Deal Value")).toHaveCount(0);
  if (process.env.SHOTS_DIR) await page.waitForTimeout(400), await page.screenshot({ path: `${process.env.SHOTS_DIR}/missed-panel.png` });
  await form.getByRole("button", { name: "Save Outcome" }).click();
  await expect(card).toContainText("Didn't Show");

  await page.goto(`${base()}/app/deals`);
  const calls = page.getByRole("region", { name: "The Team's Calls" });
  await expect(calls.locator("dl")).toHaveText("Booked1Showed0A Fit0Won0");
  await expect(page.getByRole("region", { name: "Every Deal" })).toContainText("Didn't Show");
  await expect(page.getByText("0 decided")).toBeVisible();

  // They came to the next one, and it was not for them.
  await page.goto(`${base()}/app/report/bk1`);
  await card.getByRole("button", { name: "Change Outcome" }).click();
  await form.getByText("Not A Fit", { exact: true }).click();
  await form.getByLabel("Why They Were Not A Fit").fill("One van, and no more work wanted");
  await form.getByRole("button", { name: "Save Outcome" }).click();
  await expect(card).toContainText("One van, and no more work wanted");
  await page.goto(`${base()}/app/deals`);
  await calls.getByRole("link", { name: "90 Days" }).click();
  await expect(calls.getByRole("link", { name: "90 Days" })).toHaveAttribute("aria-current", "true");
  await expect(calls.locator("dl")).toHaveText("Booked1Showed1A Fit0Won0");
  for (const width of [1440, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `at ${width}px`).toBeLessThanOrEqual(0);
  }
});

test("pushbacks from every call come together by kind, and a reply that worked becomes the team's answer", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const company = `Answers Agency ${Date.now()}`;
  await signUp(page, `answers-${Date.now()}@agency.example`, company);
  await page.goto(`${base()}/app/deals`);
  await page.getByRole("link", { name: "Answers That Worked" }).click();
  await expect(page.getByText("No Pushbacks Yet")).toBeVisible();

  await seedPastCall(company);
  await seedPushbacks(company);
  await page.reload();
  const kinds = page.getByRole("list", { name: "Pushbacks" }).getByRole("link");
  await expect(kinds).toHaveText(["Worried About The PriceHeard 4 times · 1 won", "Wants An EmailHeard 1 time · 0 won"]);
  // The won deal's reply comes first, and the lost one's is a page away.
  const replies = page.getByRole("list", { name: "Replies" }).getByRole("listitem");
  await expect(replies).toHaveCount(3);
  await expect(replies.first()).toContainText("Robin Example");
  await expect(replies.first()).toContainText("Won");
  await expect(replies.first()).toContainText("Rep: “What if we start with the missed calls and add the rest once it pays?”");
  await expect(replies.filter({ hasText: "Sam Example" })).toContainText("No reply to it.");
  await expect(replies.filter({ hasText: "Sam Example" }).getByRole("button")).toHaveCount(0);
  await page.getByRole("link", { name: "Next Page" }).click();
  await expect(replies).toHaveCount(1);
  await expect(replies.first()).toContainText("Ridge Roofing Co");
  await page.getByRole("link", { name: "Previous Page" }).click();

  const inUse = page.getByTestId("in-use");
  await expect(inUse).toContainText("Standard Question");
  await expect(replies).toHaveCount(3);
  await replies.first().getByRole("button", { name: "Save As Our Answer" }).click();
  await expect(inUse).toContainText("Your Team's Answer“What if we start with the missed calls and add the rest once it pays?”");
  await expect(replies.first()).toContainText("Your Team's Answer");
  await expect(kinds.first()).toContainText("Your answer saved");

  for (const width of [1440, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `at ${width}px`).toBeLessThanOrEqual(0);
    if (width === 1440) expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(900);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/answers-${width}.png`, fullPage: true });
  }
  await kinds.nth(1).click();
  await expect(replies).toHaveCount(1);
  await expect(replies.first()).toContainText("What should it cover?");
  await expect(page.getByRole("heading", { name: "Wants An Email" })).toBeInViewport();
  await kinds.nth(0).click();
  await inUse.getByRole("button", { name: "Use The Standard Question" }).click();
  await expect(inUse).toContainText("What would it need to bring in each month");
  expect(errors).toEqual([]);
});

test("why people book lists each reason with how the call ended, and a rep can change or remove one", async ({ page }) => {
  test.setTimeout(90_000);
  const company = `Reasons Agency ${Date.now()}`;
  await signUp(page, `reasons-${Date.now()}@agency.example`, company);
  await page.goto(`${base()}/app/deals`);
  await page.getByRole("link", { name: "Why People Book" }).click();
  await expect(page.getByText("No Reasons Yet")).toBeVisible();
  await seedReasons(company);
  await page.reload();
  const reasons = page.getByRole("list", { name: "Their Reasons" }).getByRole("listitem");
  await expect(reasons).toHaveCount(3);
  await expect(reasons.nth(0)).toContainText("“A friend told me you fixed this for her.”");
  await expect(reasons.nth(0)).toContainText("A FitWon");
  await expect(reasons.nth(1)).toContainText("Not A Fit");
  await expect(reasons.nth(1).getByText("A Fit", { exact: true })).toHaveCount(0);
  await expect(reasons.nth(2)).toContainText("No Outcome Yet");
  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `at ${width}px`).toBeLessThanOrEqual(0);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/why-${width}.png`, fullPage: true });
  }

  const panel = page.getByRole("dialog", { name: "Why Robin Example Booked" });
  await page.getByRole("button", { name: "Edit why Robin Example booked" }).click();
  await panel.getByLabel("Their Reason").fill(" ");
  await panel.getByRole("button", { name: "Save The Reason" }).click();
  await expect(panel.getByRole("alert")).toHaveText("Write the reason, or remove it from the list.");
  await panel.getByLabel("Their Reason").fill("Referred by a past client");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/why-edit.png` });
  await panel.getByRole("button", { name: "Save The Reason" }).click();
  await expect(panel).toBeHidden();
  await expect(reasons.nth(0)).toContainText("Referred by a past client");
  await page.getByRole("button", { name: "Edit why Lee Example booked" }).click();
  await page.getByRole("button", { name: "Remove From The List" }).click();
  await expect(reasons).toHaveCount(2);
  await page.reload();
  await expect(reasons).toHaveCount(2);
});

test("a won deal keeps numbers before and after, and shares the result only once the client agrees", async ({ page }) => {
  test.setTimeout(90_000);
  const company = `Results Agency ${Date.now()}`;
  await signUp(page, `results-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await page.goto(`${base()}/app/report/bk1`);
  const card = page.locator("section", { has: page.getByRole("heading", { name: "Call Outcome", level: 2 }) });
  await page.getByRole("button", { name: "Record The Outcome" }).click();
  await page.getByRole("form", { name: "Call Outcome" }).getByText("Won", { exact: true }).click();
  const form = page.getByRole("form", { name: "Call Outcome" });
  await form.getByLabel("What Closed It").fill("They saw the missed calls.");
  await form.getByRole("button", { name: "Save Outcome" }).click();

  // Nobody said a number, so the card asks for one.
  await expect(card).toContainText("No number was given on the call. Ask for one from before the work.");
  await card.getByRole("button", { name: "Add Results" }).click();
  const panel = page.getByRole("dialog", { name: "Results" });
  await panel.getByRole("combobox", { name: "Add A Number" }).click();
  await page.getByRole("option", { name: "Conversion" }).click();
  await panel.getByRole("button", { name: "Save Results" }).click();
  await expect(panel.getByRole("alert")).toHaveText("Conversion: enter the number from before the work.");
  await panel.getByLabel("Before (%)").fill("30");
  await panel.getByLabel("Day Before").fill("2026-11-02");
  await expect(panel.getByText("The Client Agreed To Share This")).toHaveCount(0);
  await panel.getByLabel("After (%)").fill("42");
  await panel.getByLabel("Day After").fill("2026-12-08");
  await expect(panel).toContainText("up 40%");
  await expect(panel).toContainText("Leads who become customers went from 30% to 42% in 36 days");
  await panel.getByRole("button", { name: "Save Results" }).click();
  await expect(panel).toHaveCount(0);
  await expect(card).toContainText("Conversion: 30% (Nov 2, 2026) to 42% (Dec 8, 2026), up 40%");

  const pastWork = async (business: string) => {
    await page.goto(`${base()}/app/report/bk1`);
    await page.getByRole("tab", { name: "Report", exact: true }).click();
    await expect(page.getByRole("button", { name: /Proof To Mention/ })).toContainText(business);
  };
  await pastWork("Summit Roofing");

  await page.getByRole("tab", { name: "After The Call" }).click();
  await card.getByRole("button", { name: "Change Results" }).click();
  await panel.getByRole("switch", { name: "The Client Agreed To Share This" }).click();
  await panel.getByLabel("Business", { exact: true }).fill("A roofer in Ohio");
  await panel.getByLabel("What You Automated").fill("Missed calls get a text with a booking link.");
  const shots = process.env.SHOTS_DIR;
  if (shots) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${shots}/plan-results-panel.png` });
  }
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  if (shots) await page.screenshot({ path: `${shots}/plan-results-phone.png` });
  await page.setViewportSize({ width: 1440, height: 900 });
  await panel.getByRole("button", { name: "Save Results" }).click();
  await expect(panel).toHaveCount(0);
  if (shots) await page.screenshot({ path: `${shots}/plan-results-card.png` });
  await pastWork("A roofer in Ohio");
});
