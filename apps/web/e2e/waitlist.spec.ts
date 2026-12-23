import { join } from "node:path";
import { betaStore, openControlDb } from "@prepwon/db";
import { expect, test } from "@playwright/test";
import { base } from "./helpers";

/**
 * The closed beta on the sign-in page. The test server lets anyone sign up,
 * so the code request is answered here with the refusal a waitlist server
 * gives; the waitlist itself is the real /api/waitlist and database.
 */
test("a refused new email joins the waitlist from the sign-in page", async ({ page }) => {
  const email = `wait-${Date.now()}@agency.example`;
  await page.route("**/api/auth/email-otp/send-verification-otp", (route) =>
    route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({ code: "BETA_WAITLIST", message: "prepwon is in a closed beta." }),
    }),
  );
  await page.goto(`${base()}/sign-in?website=agency.example`);
  // This server lets anyone sign up, so the page does not say new emails wait.
  await expect(page.getByText(/By continuing you agree/)).toBeVisible();
  await expect(page.getByText(/closed beta/)).toHaveCount(0);
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();

  await expect(page.getByRole("heading", { name: "Join the Beta Waitlist" })).toBeVisible();
  await expect(page.getByText(`${email} isn't in yet`)).toBeVisible();
  await page.getByRole("button", { name: "Join the Waitlist" }).click();
  await expect(page.getByRole("heading", { name: "You're on the List" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText(email);
  await expect(page.getByTestId("waitlist-place")).toHaveText(/^#\d+$/);
  await expect(page.getByLabel("Your share link")).toHaveValue(/\/start\?ref=[a-z0-9]{8}$/);

  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    expect(await betaStore(control.client).get(email)).toMatchObject({ status: "waiting", website: "agency.example" });
  } finally {
    control.close();
  }

  await page.getByRole("button", { name: "Use a different email" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("arriving from prepwon.com's Join the Beta form puts a refused email straight on the list", async ({ page }) => {
  const email = `site-${Date.now()}@agency.example`;
  await page.route("**/api/auth/email-otp/send-verification-otp", (route) =>
    route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ code: "BETA_WAITLIST" }) }),
  );
  // The beta form's answers ride along; one that is not a listed choice is dropped.
  const answers = { builds: "voice-ai-agency", calls: "6-20", crm: "made-up-crm" };
  await page.goto(`${base()}/sign-in?${new URLSearchParams({ email, website: "agency.example", join: "1", ...answers })}`);
  await expect(page.getByRole("heading", { name: "You're on the List" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText(email);

  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    expect(await betaStore(control.client).get(email)).toMatchObject({ builds: "voice-ai-agency", calls: "6-20", crm: null });
  } finally {
    control.close();
  }
});

test("the waitlist ignores a filled hidden field and refuses a bad email", async ({ request }) => {
  const bot = await request.post(`${base()}/api/waitlist`, { data: { email: "bot@agency.example", company: "Spam Inc" } });
  expect(bot.ok()).toBe(true);
  const bad = await request.post(`${base()}/api/waitlist`, { data: { email: "not-an-email" } });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).error).toMatch(/Enter an email address/);
});

test("a friend's share link moves the person who shared it up the line", async ({ page, request }) => {
  const stamp = Date.now();
  const sharer = `sharer-${stamp}@agency.example`;
  const joined = await request.post(`${base()}/api/waitlist`, { data: { email: sharer } });
  const before = (await joined.json()) as { place: number; shareUrl: string };
  const ref = new URL(before.shareUrl).searchParams.get("ref")!;
  // Push the sharer back so moving up shows, whatever else is on the test list.
  for (let i = 0; i < 6; i++) await request.post(`${base()}/api/waitlist`, { data: { email: `later-${stamp}-${i}@agency.example` } });
  const waiting = (await (await request.post(`${base()}/api/waitlist`, { data: { email: sharer } })).json()) as { place: number };

  const friend = `friend-${stamp}@agency.example`;
  await page.route("**/api/auth/email-otp/send-verification-otp", (route) =>
    route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ code: "BETA_WAITLIST" }) }),
  );
  await page.goto(`${base()}/sign-in?${new URLSearchParams({ email: friend, join: "1", ref })}`);
  await expect(page.getByRole("heading", { name: "You're on the List" })).toBeVisible();

  const after = (await (await request.post(`${base()}/api/waitlist`, { data: { email: sharer } })).json()) as { place: number; friends: number };
  expect(after.friends).toBe(1);
  expect(after.place).toBe(Math.max(1, waiting.place - 5));

  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    expect((await betaStore(control.client).get(friend))?.referredBy).toBe(ref);
  } finally {
    control.close();
  }
});
