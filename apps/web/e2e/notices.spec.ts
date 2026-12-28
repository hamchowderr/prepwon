import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

test("a rep gets notices in Slack, Discord and Telegram, and disconnects them", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const stamp = Date.now();
  await signUp(page, `chat-${stamp}@agency.example`, `Chat Agency ${stamp}`);

  await page.goto(`${base()}/app/connections`);
  const channels = page.getByRole("region", { name: "Channels" });
  await expect(channels.getByRole("link")).toHaveText([/^Slack/, /^Microsoft Teams/, /^Telegram/, /^Discord/]);
  const slack = page.getByRole("region", { name: "Slack" });
  const telegram = page.getByRole("region", { name: "Telegram" });

  // Slack: the sign-in comes back connected.
  await channels.getByRole("link", { name: /^Slack/ }).click();
  await slack.getByRole("button", { name: "Connect Slack" }).click();
  await expect(page).toHaveURL(/\/app\/connections\?slack=connected$/);
  await expect(page.getByRole("status").filter({ hasText: "Slack is connected." })).toBeVisible();
  await expect(slack.getByText("Agency Workspace")).toBeVisible();

  // Discord: the same, by its own sign-in.
  const discord = page.getByRole("region", { name: "Discord" });
  await page.getByRole("link", { name: "All Connections" }).click();
  await channels.getByRole("link", { name: /^Discord/ }).click();
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/discord.png`, fullPage: true });
  await discord.getByRole("button", { name: "Connect Discord" }).click();
  await expect(page).toHaveURL(/\/app\/connections\?discord=connected$/);
  await expect(page.getByRole("status").filter({ hasText: "Discord is connected." })).toBeVisible();
  await expect(discord.getByText("Sam", { exact: true })).toBeVisible();
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/discord-connected.png`, fullPage: true });

  // Telegram: a code to send the bot, then connected once the bot has it.
  await page.getByRole("link", { name: "All Connections" }).click();
  await channels.getByRole("link", { name: /^Telegram/ }).click();
  await telegram.getByRole("button", { name: "Connect Telegram" }).click();
  const codeBox = telegram.getByRole("status");
  await expect(codeBox).toContainText("Open the Prepwon bot in Telegram");
  const code = (await codeBox.locator("code").textContent())!;
  await expect(codeBox.getByRole("link", { name: "Open Telegram" })).toHaveAttribute("href", `https://t.me/prepwon_test_bot?start=${code}`);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/notices-code.png`, fullPage: true });
  expect((await fetch(`${process.env.PREPWON_E2E_API}/__chat-start?code=${code}`, { method: "POST" })).status).toBe(200);
  await codeBox.getByRole("button", { name: "Check Again" }).click();
  await expect(telegram.getByText("Connected", { exact: true })).toBeVisible();
  await expect(codeBox).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(wide).toBe(false);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/notices-390.png`, fullPage: true });

  await page.goto(`${base()}/app/connections?open=slack`);
  await slack.getByRole("button", { name: "Disconnect" }).click();
  await expect(page).toHaveURL(/chat=removed$/);
  await expect(page.getByRole("status").filter({ hasText: "Your notices stay in the app." })).toBeVisible();
  await expect(slack.getByRole("button", { name: "Connect Slack" })).toBeVisible();
  expect(errors).toEqual([]);
});
