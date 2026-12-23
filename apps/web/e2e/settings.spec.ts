import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

test("Settings opens one tab at a time, each fits the screen, and the open tab survives a reload", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const stamp = Date.now();
  await signUp(page, `settings-${stamp}@agency.example`, `Settings Agency ${stamp}`);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/settings`);

  const tabs = page.getByRole("tablist", { name: "Settings" });
  await expect(tabs.getByRole("tab")).toHaveText(["Account", "Team", "Appearance"]);
  await expect(tabs.getByRole("tab", { name: "Account" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  const checks: [string, () => Promise<void>][] = [
    ["Account", () => expect(page.getByText(`Settings Agency ${stamp}`).first()).toBeVisible()],
    ["Team", () => expect(page.getByRole("form", { name: "Invite A Teammate" })).toBeVisible()],
    ["Account", () => expect(page.getByRole("list", { name: "This Month's Use" })).toBeVisible()],
    ["Appearance", () => expect(page.getByRole("combobox", { name: "Theme Preset" })).toBeVisible()],
  ];
  for (const [name, visible] of checks) {
    await tabs.getByRole("tab", { name }).click();
    await visible();
    const over = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    expect(over, `${name} tab scrolls the page`).toBeLessThanOrEqual(0);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/settings-${name.toLowerCase()}.png` });
  }
  await expect(page).toHaveURL(/\?tab=appearance$/);
  await page.reload();
  await expect(tabs.getByRole("tab", { name: "Appearance" })).toHaveAttribute("aria-selected", "true");

  for (const width of [360, 390, 768]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `settings at ${width}px`).toBe(true);
    // Every tab sits inside the tab bar, on one row.
    const bar = (await tabs.boundingBox())!;
    for (const tab of await tabs.getByRole("tab").all()) {
      const box = (await tab.boundingBox())!;
      expect(box.y >= bar.y && box.y + box.height <= bar.y + bar.height, `tab inside its bar at ${width}px`).toBe(true);
    }
  }
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/settings-768.png`, fullPage: true });
  expect(errors).toEqual([]);
});
