import { expect, test } from "@playwright/test";
import { base, seedCallsList, signUp } from "./helpers";

const noSideScroll = () => document.documentElement.scrollWidth <= window.innerWidth;

test("Calls names each call properly, hides cancelled ones, and filters", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const company = `Calls Agency ${Date.now()}`;
  await signUp(page, `calls-${Date.now()}@agency.example`, company);
  await seedCallsList(company);
  await page.goto(`${base()}/app/calls`);

  // Upcoming by default; the cancelled call is not in it; no row is named by an email half.
  const list = page.getByRole("list", { name: "Upcoming calls" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list.getByRole("listitem").nth(0)).toContainText("Dana Ortiz");
  await expect(list.getByRole("listitem").nth(1)).toContainText("acmeplumbing.example");
  await expect(list).not.toContainText(/^john\.smith$/m);
  await expect(page.locator("#main")).not.toContainText("Sam Reyes");

  await page.getByRole("button", { name: /^Past/ }).click();
  await expect(page.getByRole("list", { name: "Past calls" }).getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("list", { name: "Past calls" })).toContainText("Lee Park");

  await page.getByRole("button", { name: /^Cancelled/ }).click();
  await expect(page.getByRole("list", { name: "Cancelled calls" })).toContainText("Sam Reyes");
  await expect(page.getByRole("list", { name: "Cancelled calls" })).toContainText("Meeting Cancelled");

  // Mine: only the call on the owner's own calendar.
  await page.getByRole("button", { name: /^Upcoming/ }).click();
  await page.getByRole("button", { name: "Mine" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText("acmeplumbing.example");
  await page.getByRole("button", { name: "Team" }).click();

  // Search by name or email.
  await page.getByRole("searchbox", { name: "Search Calls" }).fill("dana@");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Search Calls" }).fill("nobody");
  await expect(page.getByText("No call matches. Try another word.")).toBeVisible();
  await page.getByRole("searchbox", { name: "Search Calls" }).fill("");

  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `calls at ${width}px`).toBe(true);
    const shots = process.env.SHOTS_DIR;
    if (shots && (width === 390 || width === 1440)) await page.screenshot({ path: `${shots}/calls-${width}.png`, fullPage: true });
  }
  await list.getByRole("link").first().click();
  await expect(page).toHaveURL(`${base()}/app/report/cl1`);
  expect(errors).toEqual([]);
});
