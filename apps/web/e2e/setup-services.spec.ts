import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

test("setup reads the website, and the owner keeps, edits or drops what it found", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const stamp = Date.now();
  // The first read fails in the stub: skipping it still opens the app.
  await signUp(page, `sells-${stamp}@agency.example`, `Sells Agency ${stamp}`);

  await page.goto(`${base()}/app/settings`);
  await page.getByRole("link", { name: "Read Your Website Again" }).click();
  await page.waitForURL(`${base()}/app/setup/services`);
  const form = page.getByRole("form", { name: "What you sell" });
  const retry = page.getByRole("button", { name: "Try Again" });
  await expect(form.or(retry)).toBeVisible();
  if (await retry.isVisible()) {
    await expect(page.getByRole("alert").filter({ hasText: "couldn't read your website" })).toBeVisible();
    await retry.click();
  }
  await expect(form.getByLabel("What Your Company Does")).toHaveValue("We build booking and follow-up systems.");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/setup-services.png`, fullPage: true });

  // A draft nobody approved is still there after a reload.
  await page.reload();
  await expect(form.getByRole("button", { name: "Save And Add 3 Services" })).toBeVisible();

  await form.getByLabel("Name of service 1").fill("");
  await form.getByRole("button", { name: "Save And Add 3 Services" }).click();
  await expect(page.getByText("Give each service you keep a name", { exact: false })).toBeVisible();
  await form.getByLabel("Name of service 1").fill("Text Back");
  await form.getByRole("switch", { name: "Keep Website Design" }).click();
  await expect(form.getByLabel("Name of service 2")).toBeDisabled();

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/setup-services-phone.png`, fullPage: true });

  await form.getByRole("button", { name: "Save And Add 2 Services" }).click();
  await page.waitForURL(`${base()}/app/playbooks`);
  expect(errors).toEqual([]);
});
