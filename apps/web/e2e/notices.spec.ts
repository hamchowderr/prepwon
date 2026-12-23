import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

test("a rep gets notices in Slack and Telegram, and disconnects them", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const stamp = Date.now();
  await signUp(page, `chat-${stamp}@agency.example`, `Chat Agency ${stamp}`);

  await page.goto(`${base()}/app/connections?section=channels`);
  const apps = page.getByRole("list", { name: "Your Chat Apps" });
  // Teams is not set up on this server.
  await expect(apps.getByRole("button", { name: "Coming Next" })).toHaveCount(1);

  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/channels-1440.png`, fullPage: true });

  // Slack: the sign-in comes back connected.
  await apps.getByRole("button", { name: "Connect Slack" }).click();
  await expect(page).toHaveURL(/\/app\/connections\?slack=connected$/);
  await expect(page.getByRole("status").filter({ hasText: "Slack is connected." })).toBeVisible();
  await expect(apps.getByText("Agency Workspace")).toBeVisible();

  // Telegram: a code to send the bot, then connected once the bot has it.
  await apps.getByRole("button", { name: "Connect Telegram" }).click();
  const codeBox = apps.getByRole("status");
  await expect(codeBox).toContainText("Open the Prepwon bot in Telegram");
  const code = (await codeBox.locator("code").textContent())!;
  await expect(codeBox.getByRole("link", { name: "Open Telegram" })).toHaveAttribute("href", `https://t.me/prepwon_test_bot?start=${code}`);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/notices-code.png`, fullPage: true });
  expect((await fetch(`${process.env.PREPWON_E2E_API}/__chat-start?code=${code}`, { method: "POST" })).status).toBe(200);
  await page.reload();
  await expect(apps.getByRole("listitem").filter({ hasText: "Telegram" }).getByText("Connected", { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(wide).toBe(false);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/notices-390.png`, fullPage: true });

  await apps.getByRole("listitem").filter({ hasText: "Slack" }).getByRole("button", { name: "Disconnect" }).click();
  await expect(page).toHaveURL(/chat=removed$/);
  await expect(page.getByRole("status").filter({ hasText: "Your notices stay in the app." })).toBeVisible();
  await expect(apps.getByRole("button", { name: "Connect Slack" })).toBeVisible();
  expect(errors).toEqual([]);
});
