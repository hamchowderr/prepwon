import { expect, type Locator, type Page, test } from "@playwright/test";
import { base, signUp } from "./helpers";

const shot = async (page: Page, name: string, fullPage = false) => {
  if (!process.env.SHOTS_DIR) return;
  // Tabs and colours fade for a moment.
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${process.env.SHOTS_DIR}/settings-${name}.png`, fullPage });
};

/**
 * Tabs outside their bar, and tabs or options whose words or picture run past their own box.
 * Measured with letters a pixel wider: machines draw the same font a few pixels apart, and the words need room for that.
 */
const cramped = (page: Page) =>
  page.evaluate(() => {
    const wider = document.createElement("style");
    wider.textContent = "[role=tab], [role=radio] { letter-spacing: 1px !important }";
    document.head.append(wider);
    const bar = document.querySelector('[role="tablist"]')!.getBoundingClientRect();
    const past = (e: Element) => e.scrollWidth > e.clientWidth + 1;
    const outside = (e: Element) => {
      const box = e.getBoundingClientRect();
      return box.top < bar.top || box.bottom > bar.bottom || box.left < bar.left || box.right > bar.right;
    };
    const found = [
      ...[...document.querySelectorAll('[role="tablist"] [role="tab"]')].filter((e) => outside(e) || past(e)),
      ...[...document.querySelectorAll('[role="tabpanel"][data-state="active"] [role="radio"]')].filter(past),
    ].map((e) => `${e.getAttribute("role")} ${e.textContent || e.getAttribute("aria-label")}`);
    wider.remove();
    return found;
  });

/** Boxes that sit together but differ in size, and blocks side by side that do not end on one line. */
const uneven = (page: Page) =>
  page.evaluate(() => {
    const tab = document.querySelector('[role="tabpanel"][data-state="active"]')!;
    const differ = (sizes: number[]) => Math.max(...sizes) - Math.min(...sizes) > 1;
    const boxes = (list: Element[]) => list.map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0);
    const groups = [...tab.querySelectorAll('[role="radiogroup"], fieldset:has(> label), [data-even]')].filter((g) => {
      const parts = boxes([...g.children].filter((e) => e.matches("[role=radio], label, a, button")));
      return parts.length > 1 && (differ(parts.map((b) => b.width)) || differ(parts.map((b) => b.height)));
    });
    const ends = [...tab.querySelectorAll("[data-ends-together]")].filter((g) => {
      const blocks = boxes([...g.children]);
      return !differ(blocks.map((b) => b.top)) && differ(blocks.map((b) => b.bottom));
    });
    return [...groups, ...ends].map((g) => g.textContent?.slice(0, 60));
  });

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
    expect(await uneven(page), `${name}, uneven at 1440px`).toEqual([]);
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
      expect(await uneven(page), `${name}, uneven at ${width}px`).toEqual([]);
      expect(await cramped(page), `${name}, no room at ${width}px`).toEqual([]);
      if (width !== 360) await shot(page, `${name.toLowerCase().replaceAll(" ", "-")}-${width}`, true);
    }
  }
  expect(errors).toEqual([]);
});

test("the tabs and options fit a small phone in every font", async ({ page }) => {
  const stamp = Date.now();
  await signUp(page, `wide-${stamp}@agency.example`, `Wide Agency ${stamp}`);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`${base()}/app/settings?tab=appearance`);
  // While the page streams in, it holds a hidden second copy of the tabs, which would be measured too.
  await expect(page.locator('[role="tablist"]')).toHaveCount(1);
  await page.getByRole("radiogroup", { name: "Scale" }).getByRole("radio", { name: "LG" }).click();
  for (const font of await page.getByRole("radiogroup", { name: "Font", exact: true }).getByRole("radio").all()) {
    await font.click();
    await page.evaluate(() => document.fonts.ready);
    const name = await font.textContent();
    // The tabs ease to the larger size, so this waits for them to settle.
    await expect.poll(() => cramped(page), { message: `no room in ${name}`, timeout: 2000 }).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `runs past the side in ${name}`).toBeLessThanOrEqual(0);
  }
});

test("an owner words how the team opens a call, and an empty line goes back to the standard one", async ({ page }) => {
  const stamp = Date.now();
  await signUp(page, `opening-${stamp}@agency.example`, `Opening Agency ${stamp}`);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/settings`);
  const open = page.getByRole("button", { name: "Opening Lines" });
  await open.click();
  await expect(page.getByLabel("What Made Them Book")).toHaveValue("Before we start, what made you book this call?");
  await page.getByLabel("What Made Them Book").fill("What was going on when you booked?");
  await page.getByLabel("Have A Pen Ready").fill("");
  await shot(page, "opening-lines");
  await page.getByRole("button", { name: "Save The Lines" }).click();
  await expect(page.getByRole("button", { name: "Save The Lines" })).toHaveCount(0);
  await page.reload();
  await open.click();
  await expect(page.getByLabel("What Made Them Book")).toHaveValue("What was going on when you booked?");
  await expect(page.getByLabel("Have A Pen Ready")).toHaveValue(/pen and paper/);
});
