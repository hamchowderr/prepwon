import { expect, type Locator, test } from "@playwright/test";
import { base, cardAction, cardLink, seedPastCall, signUp, watch } from "./helpers";

test("the rep writes, edits and sends the follow-up page; the prospect opens and accepts it", async ({ page, context }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const company = `Follow-Up Agency ${Date.now()}`;
  await signUp(page, `owner-${Date.now()}@agency.example`, company);
  await seedPastCall(company);

  await page.goto(`${base()}/app/report/bk1`);
  // Before anything is written: the card says which services it starts with, and nothing is stretched past what is in it.
  await expect(page.getByText("It starts with Missed-Call Text Back.")).toBeVisible();
  const width = async (l: Locator) => (await l.boundingBox())!.width;
  for (const w of [360, 768, 1440]) {
    await page.setViewportSize({ width: w, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `After The Call at ${w}px`).toBeLessThanOrEqual(w);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/after-call-${w}.png`, fullPage: true });
  }
  // Four cards, two by two: the ones beside each other share one top and one bottom, and their buttons one line.
  const box = async (l: Locator) => (await l.boundingBox())!;
  const CARDS = ["What Was Said On The Call", "Call Outcome", "Follow-Up Page", "Lead Leak Audit"];
  const boxes = () => Promise.all(CARDS.map((title) => box(page.locator("section", { has: page.getByRole("heading", { name: title, level: 2 }) }))));
  // The menu opens again after the phone width, so this waits for the page to settle beside it.
  await expect.poll(async () => (await boxes())[0]!.width, { timeout: 2000 }).toBeLessThanOrEqual(560);
  const cards = await boxes();
  const buttons = await Promise.all(["Write The Notes And The Page", "Record The Outcome", "Write The Follow-Up Page", "Make The Audit"].map((name) => box(page.getByRole("button", { name, exact: true }))));
  for (const row of [cards.slice(0, 2), cards.slice(2), buttons.slice(0, 2), buttons.slice(2)]) {
    expect(new Set(row.map((b) => Math.round(b.y))).size).toBe(1);
    expect(new Set(row.map((b) => Math.round(b.y + b.height))).size).toBe(1);
  }
  expect(new Set(cards.map((b) => Math.round(b.width))).size).toBe(1);
  expect(cards[2]!.y).toBeGreaterThan(cards[0]!.y + cards[0]!.height);
  expect(cards[0]!.width).toBeLessThanOrEqual(560);
  expect(await width(page.getByRole("button", { name: "Record The Outcome" }))).toBeLessThan(220);
  await page.getByRole("button", { name: "Write The Follow-Up Page" }).click();
  // Written, the page is a short card like the ones beside it; what is on it is changed beside the page.
  await expect(page.getByRole("region", { name: "Services On The Page" }).getByRole("listitem")).toHaveText([/Missed-Call Text Back/]);
  await expect(page.getByLabel("Pay Link")).toHaveCount(0);
  await expect(page.getByLabel("Subject")).toHaveCount(0);
  const written = await boxes();
  for (const row of [written.slice(0, 2), written.slice(2)]) expect(new Set(row.map((b) => `${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)}`)).size).toBe(1);
  const change = page.getByRole("dialog", { name: "Change The Page" });
  const openChange = () => cardAction(page, "The Follow-Up Page", "Change The Page");
  await openChange();
  await page.getByRole("button", { name: "Change The Words And Parts" }).click();
  await expect(page.getByLabel("Headline")).toHaveValue("Every call answered, even on a roof");
  await expect(page.getByLabel("Missed-Call Text Back")).toBeChecked();

  await page.getByLabel("Headline").fill("Every call answered");
  await page.getByLabel("Review Requests").check();
  // Each part says where it came from, to the rep only, and can be left off.
  await expect(page.getByText("Call 03:12: “I want both crews full by spring”")).toBeVisible();
  await page.getByRole("switch", { name: "What You Left Out" }).click();
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect(change).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Services On The Page" }).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Save Changes" })).toHaveCount(0);
  await page.reload();
  await openChange();
  await page.getByRole("button", { name: "Change The Words And Parts" }).click();
  await expect(page.getByRole("switch", { name: "What You Left Out" })).not.toBeChecked();
  await expect(page.getByRole("switch", { name: "Their Goal" })).toBeChecked();
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/follow-up-parts.png`, fullPage: true });
  // Stripe is not connected: the rep pastes their own pay link.
  await expect(page.getByRole("link", { name: "connect Stripe" })).toHaveAttribute("href", "/app/connections?open=stripe");
  await page.getByLabel("Pay Link").fill("http://pay.example.com/acme");
  await page.keyboard.press("Escape");
  // What was typed is kept, and the card says it is not saved yet.
  await expect(page.getByRole("button", { name: "Save Changes" })).toBeVisible();
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/follow-up-unsaved.png`, animations: "disabled" });
  // The email waits with the page, and one press approves both.
  await cardAction(page, "The Follow-Up Page", "Read The Email");
  await expect(page.getByLabel("Subject")).toHaveValue("Every call answered, even on a roof, Dana");
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(/^Hi Dana,[\s\S]*\/f\/[^/]+\/bk1\?token=/);
  await expect(page.getByText("To dana@ridgeroofing.example")).toBeVisible();
  await page.getByLabel("Subject").fill("Your plan, Dana");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/follow-up-email.png` });
  await page.keyboard.press("Escape");
  // Until then only the rep can see the page.
  const preview = await cardLink(page, "The Follow-Up Page", "See The Page");
  expect((await page.request.get(preview)).status()).toBe(200);
  expect((await page.request.get(preview, { headers: { cookie: "" } })).status()).toBe(404);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/follow-up-approve.png`, fullPage: true });
  const opened: string[] = [];
  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.enable");
  cdp.on("Page.frameRequestedNavigation", (e) => opened.push(e.url));
  await page.getByRole("button", { name: "Approve And Open My Email" }).click();
  await expect(page.getByText("The pay link must start with https://")).toBeVisible();
  await openChange();
  await expect(change.getByText("The pay link must start with https://")).toBeVisible();
  await page.getByLabel("Pay Link").fill("https://pay.example.com/acme");
  await page.keyboard.press("Escape");
  expect(opened).toEqual([]);
  await page.getByRole("button", { name: "Approve And Open My Email" }).click();
  await expect(page.getByText("Not opened yet.")).toBeVisible();
  const mailto = /^mailto:dana%40ridgeroofing\.example\?subject=Your%20plan%2C%20Dana&body=Hi%20Dana/;
  await expect.poll(() => opened[0]).toMatch(mailto);
  // Nothing was sent by prepwon, so nothing says so.
  await expect(page.getByText("Link Live", { exact: true })).toBeVisible();
  await expect(page.getByText("Sent", { exact: true })).toHaveCount(0);
  await cardAction(page, "The Follow-Up Page", "Read The Email");
  await expect(page.getByRole("link", { name: "Open In Email" })).toHaveAttribute("href", mailto);
  await page.keyboard.press("Escape");
  const link = await page.getByRole("link", { name: "Open The Page" }).getAttribute("href");
  expect(link).toMatch(/\/f\/[^/]+\/bk1\?token=/);

  // Neither the rep checking the page nor a chat app's link preview is the prospect opening it.
  const own = await context.newPage();
  await own.goto(link!);
  await expect(own.getByRole("heading", { level: 1 })).toHaveText("Every call answered");
  await own.close();
  expect((await page.request.get(link!, { headers: { "user-agent": "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)", cookie: "" } })).status()).toBe(200);
  await page.reload();
  await expect(page.getByText("Not opened yet.")).toBeVisible();

  // The prospect: no sign-in, the rep's prices, and an accept.
  const prospect = await context.browser()!.newPage();
  await prospect.setViewportSize({ width: 390, height: 844 });
  watch(prospect, errors);
  await prospect.goto(link!);
  await expect(prospect.getByRole("heading", { level: 1 })).toHaveText("Every call answered");
  await expect(prospect.getByText("$2,400").first()).toBeVisible();
  // The link's preview, as a social site reads it: the agency's name, never prepwon's own pitch.
  await expect(prospect).toHaveTitle("Your Plan From Deals Agency");
  await expect(prospect.locator('meta[property="og:title"]')).toHaveAttribute("content", "Your Plan From Deals Agency");
  await expect(prospect.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "Deals Agency");
  await expect(prospect.locator('meta[property="og:description"], meta[name="description"]')).toHaveCount(2);
  expect(await prospect.locator("head").innerHTML()).not.toContain("prepwon learns");
  // One visit is one open, though the preview and the page both read the follow-up.
  await page.reload();
  await expect(page.getByText(/Opened 1 time,/)).toBeVisible();
  await expect(page.getByText("Opened", { exact: true })).toBeVisible();
  const over = await prospect.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  if (process.env.SHOTS_DIR) await prospect.screenshot({ path: `${process.env.SHOTS_DIR}/follow-up-page-390.png`, fullPage: true });
  await prospect.getByRole("button", { name: "Accept The Plan" }).click();
  await expect(prospect.getByText("Type your name to accept.")).toBeVisible();
  await prospect.getByLabel("Your Name").fill("Dana Ortiz");
  await prospect.getByRole("button", { name: "Accept The Plan" }).click();
  await expect(prospect.getByRole("status")).toContainText(/Accepted by Dana Ortiz/);
  await expect(prospect.getByRole("link", { name: "Pay Now" })).toHaveAttribute("href", "https://pay.example.com/acme");
  if (process.env.SHOTS_DIR) await prospect.screenshot({ path: `${process.env.SHOTS_DIR}/follow-up-pay-390.png`, fullPage: true });

  // A wrong token finds nothing.
  await prospect.goto(link!.replace(/token=.*/, "token=wrong"));
  await expect(prospect.getByText("404").or(prospect.getByText(/could not be found/i)).first()).toBeVisible();
  await prospect.close();

  await page.reload();
  await expect(page.getByText("Accepted by Dana Ortiz")).toBeVisible();
  if (process.env.SHOTS_DIR) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/follow-up-panel-1440.png`, fullPage: true });
  }
  // The rep's own link: only they know when it is paid.
  await expect(page.getByText("Not paid yet.")).toBeVisible();
  await page.getByRole("button", { name: "Mark As Paid" }).click();
  await expect(page.getByText("Paid", { exact: true })).toBeVisible();
  await page.reload();
  // A click before the reloaded page's script is up does nothing, so it is pressed until it takes.
  await expect(async () => {
    await page.getByRole("button", { name: "Mark As Not Paid" }).click({ timeout: 1000 });
    await expect(page.getByText("Not paid yet.")).toBeVisible({ timeout: 2000 });
  }).toPass();
  // 400 is the refused http:// pay link, 404 the wrong token.
  expect(errors.filter((e) => !/status of (400|404)/.test(e))).toEqual([]);
});
