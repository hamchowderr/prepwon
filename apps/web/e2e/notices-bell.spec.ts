import { expect, type Page, test } from "@playwright/test";
import { base, seedNotices, seedPastCall, signUp } from "./helpers";

const bell = (page: Page) => page.getByRole("button", { name: /^Notices/ });
const panel = (page: Page) => page.getByRole("dialog", { name: "Notices" });

test("the bell counts new notices on every page, and opening it marks them read", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const company = `Bell Agency ${Date.now()}`;
  await signUp(page, `bell-${Date.now()}@agency.example`, company);

  await expect(bell(page)).toHaveAccessibleName("Notices");
  await bell(page).click();
  await expect(panel(page).getByText("Nothing yet.", { exact: false })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);

  await seedPastCall(company);
  await seedNotices(company, 7);
  const shots = process.env.SHOTS_DIR;
  for (const path of ["/app", "/app/calls", "/app/report", "/app/calendar", "/app/playbooks", "/app/settings"]) {
    await page.goto(base() + path);
    await expect(bell(page), path).toHaveAccessibleName("Notices, 7 new");
  }
  await page.goto(`${base()}/app`);
  await expect(page.getByRole("heading", { name: "Notices" })).toHaveCount(0);

  await bell(page).click();
  const rows = panel(page).getByRole("listitem");
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toContainText("Prospect 1 opened their follow-up page.");
  await expect(rows.first().getByText("New", { exact: true })).toBeAttached();
  await panel(page).getByRole("button", { name: "Next Page" }).click();
  await expect(rows).toHaveCount(2);
  await expect(panel(page).getByText("6 to 7 of 7")).toBeVisible();
  // A press outside closes it.
  await page.mouse.click(400, 700);
  await expect(panel(page)).toHaveCount(0);
  await expect(bell(page)).toHaveAccessibleName("Notices");
  const read = page.waitForResponse((r) => r.url().endsWith("/api/notices"));
  await page.reload();
  await read;
  await expect(bell(page)).toHaveAccessibleName("Notices");

  // The whole panel fits, with no scroll bar, on every size.
  for (const [width, height] of [[1440, 900], [768, 900], [360, 664]] as const) {
    await page.setViewportSize({ width, height });
    await bell(page).click();
    await expect(rows).toHaveCount(5);
    const box = (await panel(page).boundingBox())!;
    expect(box.x, `left at ${width}`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `right at ${width}`).toBeLessThanOrEqual(width);
    expect(box.y + box.height, `bottom at ${width}`).toBeLessThanOrEqual(height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `sideways at ${width}`).toBe(true);
    if (shots) await page.screenshot({ path: `${shots}/bell-${width}.png` });
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
  }

  // A notice goes to its page and closes the panel.
  await bell(page).click();
  await rows.first().getByRole("link").click();
  await page.waitForURL(/\/app\/report\/bk1/);
  await expect(panel(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the bell says so when notices cannot be loaded", async ({ page }) => {
  await signUp(page, `nobell-${Date.now()}@agency.example`, `No Bell Agency ${Date.now()}`);
  await page.route("**/api/notices", (r) => r.fulfill({ status: 500, body: "{}" }));
  await page.reload();
  await bell(page).click();
  await expect(panel(page).getByText("Your notices could not be loaded.", { exact: false })).toBeVisible();
});
