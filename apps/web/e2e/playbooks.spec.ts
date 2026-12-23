import { expect, test } from "@playwright/test";
import { base, seedPastCall, signUp } from "./helpers";

const noSideScroll = () => document.documentElement.scrollWidth <= window.innerWidth;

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
  await expect(page.getByLabel("Missed-Call Text Back price")).toHaveValue("1500");

  // A price saves when the owner leaves the box, and stays after a reload.
  await page.getByLabel("Review Requests price").fill("1,200");
  await page.getByLabel("Review Requests price").blur();
  await expect.poll(async () => (await page.reload(), page.getByLabel("Review Requests price").inputValue())).toBe("1200");

  // A monthly price sits beside the one-time price, and saves on its own.
  await page.getByLabel("Review Requests monthly price").fill("297");
  await page.getByLabel("Review Requests monthly price").blur();
  await expect.poll(async () => (await page.reload(), page.getByLabel("Review Requests monthly price").inputValue())).toBe("297");
  await expect(page.getByLabel("Review Requests price")).toHaveValue("1200");

  // Adding from the library moves the item into the company's own lists.
  await page.getByRole("button", { name: "Add Speed to Lead" }).click();
  await expect(mine.getByRole("listitem")).toHaveCount(4);
  await expect(page.getByLabel("Speed to Lead price")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Add Speed to Lead" })).toHaveCount(0);

  await page.getByRole("tab", { name: /Industries/ }).click();
  await page.getByRole("button", { name: "Add Roofing" }).click();
  await expect(page.getByRole("list", { name: "Your industries" })).toContainText("Roofing");
  await expect(page.getByRole("list", { name: "Your industries" })).toContainText("1,080 Leads · 23% Close · $16,500 Sale");
  await expect(page.getByRole("list", { name: "Your industries" })).toContainText("Covers Insurance Claims, Retail Replacement, Commercial Roofing");

  await page.getByRole("button", { name: "Remove Review Requests" }).click();
  await expect(mine.getByRole("listitem")).toHaveCount(3);
  await expect(mine).not.toContainText("Review Requests");

  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `playbooks at ${width}px`).toBe(true);
    const shots = process.env.SHOTS_DIR;
    if (shots && (width === 360 || width === 390 || width === 1440)) await page.screenshot({ path: `${shots}/playbooks-${width}.png`, fullPage: true });
  }
  expect(errors).toEqual([]);
});
