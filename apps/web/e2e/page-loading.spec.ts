import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

test("a menu click shows the new page's outline before its data arrives", async ({ page }) => {
  const stamp = Date.now();
  await signUp(page, `load-${stamp}@agency.example`, `Load Agency ${stamp}`);
  // Next fetches the outline of every linked page ahead of the click.
  await page.goto(`${base()}/app`);
  await page.waitForLoadState("networkidle");

  // Hold the page's own data until the test lets it go.
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(/\/app\/deals/, async (route) => {
    if (!route.request().headers()["next-router-prefetch"]) await held;
    await route.continue();
  });
  await page.getByRole("link", { name: "Deals", exact: true }).click();
  await expect(page.getByRole("status", { name: "Loading" })).toBeVisible();
  await expect(page).toHaveURL(`${base()}/app/deals`);

  release();
  await expect(page.getByRole("heading", { name: "Deals", level: 1 })).toBeVisible();
  await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);
});

test("a missing report still answers 404", async ({ page }) => {
  const stamp = Date.now();
  await signUp(page, `missing-${stamp}@agency.example`, `Missing Agency ${stamp}`);
  expect((await page.request.get(`${base()}/app/report/no-such-booking`)).status()).toBe(404);
});
