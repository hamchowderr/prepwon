import { expect, type Page, test } from "@playwright/test";
import { base, signUp } from "./helpers";

const customize = (page: Page) => page.getByRole("dialog", { name: "Customize" });

test("the account menu has a solid background right after sign-in", async ({ page }) => {
  const stamp = Date.now();
  // Sign-up reaches /app without a full page load, which is when menus used to have no colours.
  await signUp(page, `menu-${stamp}@agency.example`, `Menu Agency ${stamp}`);
  await expect(page.locator("html")).toHaveAttribute("data-pw-preset", "default");
  await page.getByRole("button", { name: "Your account" }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  const { back, text } = await menu.evaluate((m) => ({ back: getComputedStyle(m).backgroundColor, text: getComputedStyle(m).color }));
  expect(back).toBe("rgb(23, 24, 40)");
  expect(text).toBe("rgb(242, 238, 230)");
});

test("the Customize panel shows every option with no scroll bar and closes on a press outside", async ({ page }) => {
  const stamp = Date.now();
  await signUp(page, `panel-${stamp}@agency.example`, `Panel Agency ${stamp}`);
  const panel = customize(page);
  const button = page.getByRole("button", { name: "Customize" });
  for (const [width, height] of [[1440, 900], [1280, 620], [390, 664]] as const) {
    await page.setViewportSize({ width, height });
    await button.click();
    await expect(panel).toBeVisible();
    const over = await panel.evaluate((p: HTMLElement) => [p.scrollHeight - p.clientHeight, p.scrollWidth - p.clientWidth, p.offsetWidth - p.clientWidth]);
    expect(over[0], `down at ${width}x${height}`).toBeLessThanOrEqual(0);
    expect(over[1], `sideways at ${width}x${height}`).toBeLessThanOrEqual(0);
    // Only the 1px side border takes width, never a scroll bar.
    expect(over[2], `scroll bar at ${width}x${height}`).toBeLessThanOrEqual(1);
    await panel.getByRole("button", { name: "Close" }).click();
    await expect(panel).toBeHidden();
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  // On the page.
  await button.click();
  await expect(panel).toBeVisible();
  await page.mouse.click(600, 800);
  await expect(panel).toBeHidden();
  // On the sidebar: the link works and the panel closes.
  await button.click();
  await expect(panel).toBeVisible();
  await page.locator("[data-sidebar=content]").getByRole("link", { name: "Calls", exact: true }).click();
  await page.waitForURL(`${base()}/app/calls`);
  await expect(panel).toBeHidden();
  // From the user menu it stays open once the menu has closed; choosing an option inside keeps it open too.
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Customize" }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(panel).toBeVisible();
  await panel.getByRole("combobox", { name: "Theme Preset" }).click();
  await page.getByRole("option", { name: "Slate" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-pw-preset", "slate");
  await expect(panel).toBeVisible();
});

/** What draws a line around an element beyond its own border: an outline or a ring. */
const ringed = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("a, button, [role], [tabindex]")]
      .filter((e) => {
        const c = getComputedStyle(e);
        return (c.outlineStyle !== "none" && parseFloat(c.outlineWidth) > 0) || (e.matches(":focus") && /0px 0px 0px [1-9][\d.]*px/.test(c.boxShadow));
      })
      .map((e) => e.getAttribute("aria-label") ?? e.textContent?.slice(0, 40) ?? e.tagName),
  );

test("a click never draws an outline, the keyboard still does", async ({ page }) => {
  const stamp = Date.now();
  await signUp(page, `focus-${stamp}@agency.example`, `Focus Agency ${stamp}`);
  await page.goto(`${base()}/app/settings`);
  // Escape first: a key press used to make the browser outline everything clicked after it.
  await page.keyboard.press("Escape");
  for (const tab of ["Prospect Page", "Appearance", "Account And Team"]) {
    await page.getByRole("tab", { name: tab }).click();
    await page.waitForTimeout(250);
    expect(await ringed(page), `after clicking ${tab}`).toEqual([]);
  }
  await page.getByRole("button", { name: "Your account" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Your account" })).toBeFocused();
  await page.waitForTimeout(250);
  expect(await ringed(page), "after closing the account menu").toEqual([]);
  // The menu's own edge is the app's quiet line colour, not the text colour.
  await page.getByRole("button", { name: "Your account" }).click();
  expect(await page.getByRole("menu").evaluate((m) => getComputedStyle(m).borderTopColor)).toBe("rgb(44, 45, 68)");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await page.keyboard.press("Shift+Tab");
  await page.waitForTimeout(250);
  expect((await ringed(page)).length).toBe(1);
  await page.mouse.click(700, 700);
  await page.waitForTimeout(250);
  expect(await ringed(page)).toEqual([]);
});
