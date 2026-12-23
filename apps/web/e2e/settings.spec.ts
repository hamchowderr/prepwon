import { expect, type Locator, type Page, test } from "@playwright/test";
import { base, signUp } from "./helpers";

const shot = async (page: Page, name: string, fullPage = false) => {
  if (!process.env.SHOTS_DIR) return;
  // Tabs and colours fade for a moment.
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${process.env.SHOTS_DIR}/settings-${name}.png`, fullPage });
};

test("Settings opens one tab at a time, each fits and fills the screen, and the open tab survives a reload", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const stamp = Date.now();
  await signUp(page, `settings-${stamp}@agency.example`, `Settings Agency ${stamp}`);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/settings`);

  const tabs = page.getByRole("tablist", { name: "Settings" });
  await expect(tabs.getByRole("tab")).toHaveText(["Account And Team", "Prospect Page", "Appearance"]);
  await expect(tabs.getByRole("tab", { name: "Account And Team" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Sign Out" })).toBeVisible();

  // `left`: the most of the screen's height that may stay empty under the last panel.
  const checks: { name: string; visible: Locator[]; left: number }[] = [
    { name: "Prospect Page", visible: [page.getByRole("figure", { name: "Preview" })], left: 120 },
    {
      name: "Account And Team",
      visible: [page.getByText(`Settings Agency ${stamp}`).first(), page.getByRole("list", { name: "This Month's Use" }), page.getByRole("form", { name: "Invite A Teammate" })],
      left: 260,
    },
    { name: "Appearance", visible: ["Theme Preset", "Theme Color", "Font", "Sidebar Variant"].map((name) => page.getByRole("radiogroup", { name, exact: true })), left: 40 },
  ];
  for (const { name, visible, left } of checks) {
    await tabs.getByRole("tab", { name }).click();
    for (const part of visible) await expect(part).toBeVisible();
    const { over, empty } = await page.evaluate(() => {
      const panels = [...document.querySelectorAll('[role="tabpanel"][data-state="active"] section')];
      return {
        over: document.documentElement.scrollHeight - window.innerHeight,
        empty: window.innerHeight - Math.max(...panels.map((p) => p.getBoundingClientRect().bottom)),
      };
    });
    expect(over, `${name} tab scrolls the page`).toBeLessThanOrEqual(0);
    expect(empty, `empty space under the ${name} tab`).toBeLessThanOrEqual(left);
    await shot(page, name.toLowerCase().replaceAll(" ", "-"));
  }
  await expect(page).toHaveURL(/\?tab=appearance$/);
  await page.reload();
  await expect(tabs.getByRole("tab", { name: "Appearance" })).toHaveAttribute("aria-selected", "true");

  for (const { name } of checks) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await tabs.getByRole("tab", { name }).click();
    for (const width of [360, 390, 768, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      // From 768px the menu sits beside the page and narrows it, a moment after the resize.
      if (width >= 768) await expect(page.getByRole("link", { name: "Calls", exact: true })).toBeVisible();
      // The tabs' padding eases to its phone size after a resize, so this waits for the page to settle.
      const past = () =>
        page.evaluate(() => {
          if (document.documentElement.scrollWidth <= window.innerWidth) return [];
          return [...document.querySelectorAll("main *")].filter((e) => e.getBoundingClientRect().right > window.innerWidth).map((e) => `${e.tagName} ${e.textContent?.slice(0, 40)}`);
        });
      await expect.poll(past, { message: `${name} runs past the side at ${width}px`, timeout: 2000 }).toEqual([]);
      // Every tab sits inside the tab bar. Measured in one step, because the bar moves as the page settles after a resize.
      const outside = await tabs.evaluate((list) => {
        const bar = list.getBoundingClientRect();
        return [...list.children].filter((tab) => {
          const box = tab.getBoundingClientRect();
          return box.top < bar.top || box.bottom > bar.bottom || box.left < bar.left || box.right > bar.right;
        }).length;
      });
      expect(outside, `tabs outside their bar at ${width}px`).toBe(0);
      // No option's words or picture run past its own box.
      const spilt = await page.evaluate(() =>
        [...document.querySelectorAll('[role="tabpanel"][data-state="active"] [role="radio"]')].filter((o) => o.scrollWidth > o.clientWidth + 1).map((o) => o.textContent || o.getAttribute("aria-label")),
      );
      expect(spilt, `options past their box at ${width}px`).toEqual([]);
      if (width !== 360) await shot(page, `${name.toLowerCase().replaceAll(" ", "-")}-${width}`, true);
    }
  }
  expect(errors).toEqual([]);
});
