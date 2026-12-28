import { expect, type Page, test } from "@playwright/test";
import { PLAYBOOK_TEMPLATES, SERVICE_TEMPLATES } from "@prepwon/domain";
import { base, pressOutside, seedPastCall, signUp } from "./helpers";

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${name}.png`, animations: "disabled" });
};

const noSideScroll = () => document.documentElement.scrollWidth <= window.innerWidth;

/** Elements inside the page that scroll on their own. */
const innerScrollers = () =>
  [...document.querySelectorAll("main *")]
    .filter((el) => {
      const { overflowX, overflowY } = getComputedStyle(el);
      return (/auto|scroll/.test(overflowY) && el.clientHeight > 0) || (/auto|scroll/.test(overflowX) && el.clientWidth > 0);
    })
    .map((el) => el.className);

/** The open dialog fits the window, so nothing in it scrolls. */
const dialogFits = (page: Page) => page.getByRole("dialog").evaluate((el) => el.scrollHeight <= el.clientHeight);

const pageFits = () => document.documentElement.scrollHeight <= window.innerHeight;

/** Opens the shared list, adds everything named and closes it. */
async function add(page: Page, button: "Add Service" | "Add Industry", names: string[]) {
  await page.getByRole("button", { name: button, exact: true }).click();
  for (const name of names) {
    await page.getByRole("button", { name: `Add ${name}`, exact: true }).click();
    await expect(page.getByRole("button", { name: `Add ${name}`, exact: true })).toHaveCount(0);
  }
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("a new company starts with a short page and adds from the whole library", async ({ page }) => {
  test.setTimeout(120_000);
  await signUp(page, `fresh-${Date.now()}@agency.example`, `Fresh Agency ${Date.now()}`);
  await page.goto(`${base()}/app/playbooks`);
  await expect(page.getByText("Sample", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveCount(0);
  // The library stays out of the way until it is asked for.
  await expect(page.getByRole("button", { name: "Add Voice Agent" })).toHaveCount(0);

  await page.getByRole("button", { name: "Add Service", exact: true }).click();
  const shared = page.getByRole("list", { name: "Add Services" });
  await expect(shared.getByRole("listitem")).toHaveCount(SERVICE_TEMPLATES.length);
  // Each category has its own tag colour, and its services sit together.
  const tags = await shared.locator("[data-category]").evaluateAll((els) =>
    els.map((el) => ({ category: el.getAttribute("data-category"), color: getComputedStyle(el).backgroundColor })),
  );
  expect(tags.map((t) => t.category).filter((c, i, all) => c !== all[i - 1])).toEqual(["leads", "conv", "tx", "sale", "margin"]);
  expect(new Set(tags.map((t) => t.color)).size).toBe(5);

  // A press outside closes it.
  await pressOutside(page, 5, 5);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Add Industry", exact: true }).click();
  await expect(page.getByRole("list", { name: "Add Industries" }).getByRole("listitem")).toHaveCount(PLAYBOOK_TEMPLATES.length);
  await page.keyboard.press("Escape");

  // Both lists fit a laptop and a phone without scrolling.
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    for (const button of ["Add Service", "Add Industry"]) {
      await page.getByRole("button", { name: button, exact: true }).click();
      expect(await dialogFits(page), `${button} at ${width}px`).toBe(true);
      if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${button.toLowerCase().replace(" ", "-")}-${width}.png`, animations: "disabled" });
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
  }

  // Even with everything added, the page fits one laptop screen.
  await page.setViewportSize({ width: 1440, height: 900 });
  await add(page, "Add Service", SERVICE_TEMPLATES.map((t) => t.name));
  await add(page, "Add Industry", PLAYBOOK_TEMPLATES.map((t) => t.name));
  await expect(page.getByRole("list", { name: "Your services" }).getByRole("listitem")).toHaveCount(SERVICE_TEMPLATES.length);
  await expect(page.getByRole("list", { name: "Your industries" }).getByRole("listitem")).toHaveCount(PLAYBOOK_TEMPLATES.length);
  expect(await page.evaluate(pageFits)).toBe(true);
  expect(await page.evaluate(innerScrollers)).toEqual([]);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/everything-1440.png` });
});

test("a company with a booking sees its own deals and playbooks, never the sample", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const company = `Real Agency ${Date.now()}`;
  await signUp(page, `real-${Date.now()}@agency.example`, company);
  await seedPastCall(company);

  for (const path of ["/app/deals", "/app/playbooks", "/app/calls"]) {
    await page.goto(`${base()}${path}`);
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.getByText("Sample", { exact: false }), path).toHaveCount(0);
  }

  await page.goto(`${base()}/app/deals`);
  await expect(page.getByText("No Deals Yet")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Your Calls" })).toHaveAttribute("href", "/app/calls");

  // The services the company sells, with its own prices.
  await page.goto(`${base()}/app/playbooks`);
  const mine = page.getByRole("list", { name: "Your services" });
  await expect(mine.getByRole("listitem")).toHaveCount(3);
  await expect(mine).toContainText("$1,500");

  // A service opens its prices. One saves when the owner leaves the box, and stays after a reload.
  const reviews = mine.getByRole("button", { name: /^Review Requests/ });
  await reviews.click();
  await page.getByLabel("Review Requests price").fill("1,200");
  await page.getByLabel("Review Requests monthly price").fill("297");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(reviews).toContainText("$1,200 + $297/mo");
  await page.reload();
  await expect(reviews).toContainText("$1,200 + $297/mo");

  // Running costs sit beside the prices and never change them.
  await reviews.click();
  await page.getByLabel("Review Requests running costs").fill("Texts, billed to you");
  await page.getByLabel("Review Requests running cost limit").fill("$40");
  await shot(page, "service-details");
  await page.getByRole("button", { name: "Done" }).click();
  await page.reload();
  await expect(reviews).toContainText("$1,200 + $297/mo");
  await reviews.click();
  await expect(page.getByLabel("Review Requests running costs")).toHaveValue("Texts, billed to you");
  await expect(page.getByLabel("Review Requests running cost limit")).toHaveValue("40");
  await page.keyboard.press("Escape");

  // A trial is saved whole, says so in its heading, and leaves the prices as they are.
  await reviews.click();
  const form = page.getByRole("region", { name: "Review Requests trial" });
  const trial = form.getByRole("heading");
  await expect(trial).toHaveText("Paid Trial Not Offered");
  await form.getByLabel("Trial Price ($)").fill("200");
  await form.getByLabel("Days").fill("14");
  await form.getByLabel("It Works When").fill("Ten new reviews are in");
  await form.getByRole("button", { name: "Save Trial" }).click();
  await expect(trial).toHaveText("Paid Trial Not Offered");
  await form.getByLabel("Afterwards").fill("Keep it at the full price, or stop");
  await shot(page, "service-trial");
  await form.getByRole("button", { name: "Save Trial" }).click();
  await expect(trial).toHaveText("Paid Trial $200 For 14 Days");
  await expect(form.getByLabel("It Works When")).toHaveValue("Ten new reviews are in");
  await form.getByRole("button", { name: "Stop Trial" }).click();
  await expect(trial).toHaveText("Paid Trial Not Offered");
  await page.keyboard.press("Escape");
  await expect(reviews).toContainText("$1,200 + $297/mo");

  // A press outside closes the details and still saves the price.
  await reviews.click();
  await page.getByLabel("Review Requests price").fill("1300");
  await pressOutside(page, 300, 600);
  await expect(page.getByLabel("Review Requests price")).toHaveCount(0);
  await expect(reviews).toContainText("$1,300 + $297/mo");

  await add(page, "Add Service", ["Speed to Lead"]);
  await expect(mine.getByRole("listitem")).toHaveCount(4);
  await expect(mine.getByRole("button", { name: /^Speed to Lead/ })).toContainText("Set A Price");

  await add(page, "Add Industry", ["Roofing"]);
  await page.getByRole("list", { name: "Your industries" }).getByRole("button", { name: "Roofing" }).click();
  const roofing = page.getByRole("dialog", { name: "Roofing" });
  await expect(roofing).toContainText(/Leads A Year\s*1,080\s*Close Rate\s*23%\s*Average Sale\s*\$16,500/);
  await expect(roofing).toContainText("Covers Insurance Claims, Retail Replacement, Commercial Roofing");
  await page.keyboard.press("Escape");

  await reviews.click();
  await page.getByRole("button", { name: "Remove Review Requests" }).click();
  await expect(mine.getByRole("listitem")).toHaveCount(3);
  await expect(mine).not.toContainText("Review Requests");

  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `playbooks at ${width}px`).toBe(true);
    expect(await page.evaluate(innerScrollers), `inner scroll areas at ${width}px`).toEqual([]);
    const shots = process.env.SHOTS_DIR;
    if (shots && (width === 360 || width === 390 || width === 1440)) await page.screenshot({ path: `${shots}/playbooks-${width}.png`, fullPage: true });
  }
  expect(errors).toEqual([]);
});
