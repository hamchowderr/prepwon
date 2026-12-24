import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

test("a page open while a new version goes live reloads itself and says so", async ({ page }) => {
  const stamp = Date.now();
  await signUp(page, `stale-${stamp}@agency.example`, `Stale Agency ${stamp}`);
  await page.goto(`${base()}/app/connections?open=fluentcrm`);
  // The button's id from an older version: the real server answers that it does not know it.
  await page.route("**/app/connections*", async (route) => {
    const headers = route.request().headers();
    if (!headers["next-action"]) return route.continue();
    await route.continue({ headers: { ...headers, "next-action": `60${"ab".repeat(20)}` } });
  });
  const address = page.getByLabel("Site Address");
  const connect = page.getByRole("button", { name: "Connect FluentCRM" });
  await address.fill("www.agency.example");
  await Promise.all([page.waitForEvent("load"), connect.click()]);
  await expect(page.getByRole("status").filter({ hasText: "This page was updated. Please try that again." })).toBeVisible();
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/stale-page.png` });

  // The new page's button works.
  await page.unrouteAll();
  await address.fill("www.agency.example");
  await connect.click();
  await expect(page.getByText("FluentCRM isn't active on it")).toBeVisible();
});
