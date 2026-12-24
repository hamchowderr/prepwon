import { expect, test } from "@playwright/test";
import { base, seedPastCall, signUp } from "./helpers";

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
