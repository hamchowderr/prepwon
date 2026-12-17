import { expect, test } from "@playwright/test";
import { base, seedPastCall, signUp } from "./helpers";

test("the rep writes, edits and sends the follow-up page; the prospect opens and accepts it", async ({ page, context }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const company = `Follow-Up Agency ${Date.now()}`;
  await signUp(page, `owner-${Date.now()}@agency.example`, company);
  await seedPastCall(company);

  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("button", { name: "Write The Follow-Up Page" }).click();
  await expect(page.getByLabel("Headline")).toHaveValue("Every call answered, even on a roof");
  await expect(page.getByLabel("Missed-Call Text Back")).toBeChecked();

  await page.getByLabel("Headline").fill("Every call answered");
  await page.getByLabel("Review Requests").check();
  await page.getByRole("button", { name: "Make The Link Live" }).click();
  await expect(page.getByText("Not opened yet.")).toBeVisible();
  const link = await page.getByRole("link", { name: "Open The Page" }).getAttribute("href");
  expect(link).toMatch(/\/f\/org\/bk1\?token=/);

  // The prospect: no sign-in, the rep's prices, and an accept.
  const prospect = await context.browser()!.newPage();
  await prospect.setViewportSize({ width: 390, height: 844 });
  await prospect.goto(link!);
  await expect(prospect.getByRole("heading", { level: 1 })).toHaveText("Every call answered");
  await expect(prospect.getByText("$2,400")).toBeVisible();
  const over = await prospect.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  if (process.env.SHOTS_DIR) await prospect.screenshot({ path: `${process.env.SHOTS_DIR}/follow-up-page-390.png`, fullPage: true });
  await prospect.getByRole("button", { name: "Accept The Plan" }).click();
  await expect(prospect.getByText("Type your name to accept.")).toBeVisible();
  await prospect.getByLabel("Your Name").fill("Dana Ortiz");
  await prospect.getByRole("button", { name: "Accept The Plan" }).click();
  await expect(prospect.getByRole("status")).toHaveText(/Accepted by Dana Ortiz/);

  // A wrong token finds nothing.
  await prospect.goto(link!.replace(/token=.*/, "token=wrong"));
  await expect(prospect.getByText("404").or(prospect.getByText(/could not be found/i)).first()).toBeVisible();
  await prospect.close();

  await page.reload();
  await expect(page.getByText("Accepted by Dana Ortiz")).toBeVisible();
  if (process.env.SHOTS_DIR) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/follow-up-panel-1440.png`, fullPage: true });
  }
  expect(errors.filter((e) => !/status of 404/.test(e))).toEqual([]);
});
