import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

test("Settings shows this month's use and which caps are used up", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const stamp = Date.now();
  await signUp(page, `usage-${stamp}@agency.example`, `Usage Agency ${stamp}`);

  await page.goto(`${base()}/app/settings?tab=usage`);
  const list = page.getByRole("list", { name: "This Month's Use" });
  await expect(page.getByText("Resets January 1")).toBeVisible();
  const minutes = list.getByRole("listitem").filter({ hasText: "Notetaker Minutes" });
  await expect(minutes).toContainText("300 of 600");
  await expect(minutes.getByRole("progressbar", { name: "Notetaker Minutes" })).toHaveAttribute("aria-valuenow", "50");
  await expect(minutes).not.toContainText("Used up");
  const reports = list.getByRole("listitem").filter({ hasText: "Reports" });
  await expect(reports).toContainText("50 of 50");
  await expect(reports).toContainText("Used up. This pauses until January 1.");
  const ai = list.getByRole("listitem").filter({ hasText: "AI Allowance" });
  await expect(ai).toContainText("1.3M · No Cap");
  await expect(ai.getByRole("progressbar")).toHaveCount(0);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/usage.png`, fullPage: true });
  expect(errors).toEqual([]);
});
