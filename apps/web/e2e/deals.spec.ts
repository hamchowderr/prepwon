import { expect, test } from "@playwright/test";
import { base, seedPastCall, seedPushbacks, signUp } from "./helpers";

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
  await page.getByRole("button", { name: "Won", exact: true }).click();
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
