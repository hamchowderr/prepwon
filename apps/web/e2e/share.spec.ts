import { expect, type Page, test } from "@playwright/test";
import { base, codeFor, signUp } from "./helpers";

async function openInvite(page: Page) {
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Invite Friends" }).click();
  const dialog = page.getByRole("dialog", { name: "Invite Friends" });
  await expect(dialog.getByLabel("Your share link")).toHaveValue(/\/start\?ref=[a-z0-9]{8}$/);
  return dialog;
}

/** The test server has sign-ups open, as after the beta. */
test("someone in the app shares their link, and a friend who signs up with it counts once", async ({ page, browser, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const stamp = Date.now();
  await signUp(page, `sharer-in-${stamp}@agency.example`, `Sharing Agency ${stamp}`);
  let dialog = await openInvite(page);
  await expect(dialog.getByTestId("friends-joined")).toHaveText("Nobody has joined with your link yet.");
  await expect(dialog.getByText(/waitlist/)).toHaveCount(0);
  const link = await dialog.getByLabel("Your share link").inputValue();
  await dialog.getByRole("button", { name: "Copy Link" }).click();
  await expect(dialog.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  // The friend arrives as prepwon.com's form sends them on, code included.
  const ref = new URL(link).searchParams.get("ref")!;
  const friend = `friend-in-${stamp}@agency.example`;
  const theirs = await browser.newPage({ extraHTTPHeaders: { "x-forwarded-for": `10.9.${stamp % 250}.7` } });
  await theirs.goto(`${base()}/sign-in?${new URLSearchParams({ email: friend, website: "friend.example", join: "1", ref })}`);
  await theirs.getByLabel("Sign-in code").fill(await codeFor(friend));
  await theirs.waitForURL(/\/app\/setup/);
  await theirs.close();

  await page.reload();
  dialog = await openInvite(page);
  await expect(dialog.getByTestId("friends-joined")).toHaveText("1 friend has joined with your link.");
  await expect(dialog.getByLabel("Your share link")).toHaveValue(link);

  // Someone who already has a company credits nobody.
  const other = (await (await page.request.post(`${base()}/api/share`, { data: { ref } })).json()) as { credited: boolean };
  expect(other.credited).toBe(false);
});

test("the invite box fits a phone, and says so when the link can't load", async ({ page }) => {
  const stamp = Date.now();
  await signUp(page, `phone-share-${stamp}@agency.example`, `Phone Agency ${stamp}`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/share", (route) => route.fulfill({ status: 503, json: {} }), { times: 1 });
  await page.getByRole("button", { name: "Show or hide the sidebar" }).click();
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Invite Friends" }).click();
  const dialog = page.getByRole("dialog", { name: "Invite Friends" });
  await expect(dialog.getByRole("alert")).toHaveText("We couldn't load your link.");
  await dialog.getByRole("button", { name: "Try Again" }).click();
  await expect(dialog.getByLabel("Your share link")).toHaveValue(/\/start\?ref=/);
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("a signed-out request gets no share link", async ({ request }) => {
  expect((await request.get(`${base()}/api/share`)).status()).toBe(401);
  expect((await request.post(`${base()}/api/share`, { data: { ref: "abcdefgh" } })).status()).toBe(401);
  expect((await request.post(`${base()}/api/share`, { data: {} })).status()).toBe(400);
});
