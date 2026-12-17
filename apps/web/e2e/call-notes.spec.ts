import { expect, test } from "@playwright/test";
import { base, seedCallNotes, seedPastCall, signUp } from "./helpers";

test("notes written after a call show on its report, and the notice links there from Home", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const company = `Notes Agency ${Date.now()}`;
  await signUp(page, `owner-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await seedCallNotes(company);

  await page.goto(`${base()}/app`);
  const notices = page.getByRole("region", { name: "Notices" });
  await notices.getByRole("link", { name: /Notes from your call are ready/ }).click();
  await page.waitForURL(/\/app\/report\/bk1/);

  const notes = page.getByRole("region", { name: "Call Notes" });
  await expect(notes.getByText("Ready", { exact: true })).toBeVisible();
  await expect(notes.getByText("Dana runs Ridge Roofing with two crews.", { exact: false })).toBeVisible();
  await expect(notes.getByText("You: Send the follow-up page with prices (today)")).toBeVisible();
  await expect(notes.getByText("Saved To CRM")).toBeVisible();

  const shots = process.env.SHOTS_DIR;
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const path of ["/app", "/app/report/bk1"]) {
      await page.goto(base() + path);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
      if (shots) await page.screenshot({ path: `${shots}/notes${path.replaceAll("/", "-")}-${width}.png`, fullPage: true });
    }
  }
  expect(errors).toEqual([]);
});
