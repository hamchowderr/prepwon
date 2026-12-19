import { mkdirSync, readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

const base = () => process.env.BASE_URL!;

const APP_PAGES: { path: string; heading: RegExp; real?: boolean }[] = [
  { path: "/app", heading: /^Get Your First Report$/ },
  { path: "/app/calls", heading: /Bright Smile Ortho/ },
  { path: "/app/report", heading: /Ridge Flooring/ },
  { path: "/app/deals", heading: /^Deals$/ },
  { path: "/app/calendar", heading: /^Calendar$/ },
  { path: "/app/playbooks", heading: /^Playbooks$/ },
  { path: "/app/connections", heading: /^Connections$/ },
  { path: "/app/live", heading: /^Live Calls$/, real: true },
  { path: "/app/live/sample", heading: /When a call goes to voicemail/ },
  { path: "/app/settings", heading: /^Settings$/ },
];

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`${page.url()}: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`${page.url()}: ${err.message}`));
  return errors;
}

/** A 1440-wide screenshot as tall as the page, so the fixed sidebar spans it. */
async function shot(page: Page, path: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: 1440, height: Math.max(900, height) });
  await page.screenshot({ path });
  await page.setViewportSize({ width: 1440, height: 900 });
}

/**
 * Better Auth allows 3 code requests a minute per client address, read from
 * X-Forwarded-For. Each test gets its own address so the tests don't share the limit.
 */
async function ownAddress(page: Page) {
  const n = () => Math.floor(Math.random() * 254) + 1;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${n()}.${n()}.${n()}` });
}

/** The newest code the server wrote to the test mailbox for this address. */
async function codeFor(email: string): Promise<string> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    let text = "";
    try {
      text = readFileSync(process.env.PREPWON_TEST_MAILBOX!, "utf8");
    } catch {
      // not written yet
    }
    const codes = text
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { email: string; code?: string })
      .filter((m): m is { email: string; code: string } => m.email === email && Boolean(m.code));
    if (codes.length > 0) return codes.at(-1)!.code;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No sign-in code for ${email}`);
}

async function signIn(page: Page, email: string, website = "sample.example") {
  await page.goto(`${base()}/sign-in?website=${website}`);
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.getByLabel("Sign-in code").fill(await codeFor(email));
  await page.waitForURL(/\/app\/setup\?website=/);
}

test("/app sends a signed-out visitor to /sign-in", async ({ page }) => {
  for (const path of ["/app", "/app/calls", "/app/setup"]) {
    await page.goto(base() + path);
    await expect(page).toHaveURL(`${base()}/sign-in`);
  }
});

test("a wrong code says so and keeps the person on the code step", async ({ page }) => {
  await ownAddress(page);
  const errors = watchErrors(page);
  const email = `wrong-${Date.now()}@sample.example`;
  await page.goto(`${base()}/sign-in?email=${encodeURIComponent(email)}`);
  // Arriving with ?email= sends the code at once.
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const right = await codeFor(email);
  await page.getByLabel("Sign-in code").fill(right === "000000" ? "111111" : "000000");
  await expect(page.getByText("That code isn't right.", { exact: false })).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in/);
  // Better Auth answers a wrong code with a 400, which the browser logs; nothing else may error.
  expect(errors.filter((e) => !/status of 400/.test(e))).toEqual([]);
});

test("sign in, set up the company, open every app page, sign out", async ({ page }) => {
  test.setTimeout(90_000);
  await ownAddress(page);
  const errors = watchErrors(page);
  const email = `owner-${Date.now()}@sample.example`;
  const shots = process.env.SHOTS_DIR;
  if (shots) mkdirSync(shots, { recursive: true });
  await signIn(page, email);
  if (shots) await shot(page, `${shots}/setup.png`);

  await expect(page.getByRole("heading", { name: "Your company" })).toBeVisible();
  await expect(page.getByLabel("Your company's website")).toHaveValue("sample.example");
  await page.getByLabel("Company name").fill("");
  await page.getByRole("button", { name: "Continue to Prepwon" }).click();
  await expect(page.getByText("Enter your company's name.")).toBeVisible();
  await page.getByLabel("Company name").fill("Sample Company");
  await page.getByRole("button", { name: "Continue to Prepwon" }).click();
  await page.waitForURL(`${base()}/app`);
  await expect(page.getByRole("navigation").or(page.locator("[data-sidebar=sidebar]")).first()).toContainText("Sample Company");

  // The sidebar: inset (no border line down its edge), Settings only in the account menu.
  const sidebar = page.locator("[data-slot=sidebar-container]");
  expect(await sidebar.evaluate((el) => getComputedStyle(el).borderRightWidth)).toBe("0px");
  const nav = page.locator("[data-sidebar=content]");
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveCount(0);
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await page.waitForURL(`${base()}/app/settings`);
  await expect(page.locator("header").getByText("Settings", { exact: true })).toBeVisible();

  // Setup again goes straight to the app: one organisation per owner.
  await page.goto(`${base()}/app/setup`);
  await expect(page).toHaveURL(`${base()}/app`);

  for (const { path, heading, real } of APP_PAGES) {
    const response = await page.goto(base() + path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator("h1").first()).toHaveText(heading);
    // Home shows first steps before any booking; Live Calls lists real calls only (a new company sees the empty state);
    // the other pages show their samples.
    if (real) await expect(page.getByText("No Calls Live Right Now")).toBeVisible();
    else if (path !== "/app") await expect(page.getByText("Sample", { exact: false }).first()).toBeVisible();
    if (shots) await shot(page, `${shots}/${path === "/app" ? "home" : path.split("/").pop()}.png`);
  }

  // Connections: one section at a time; no operator keys on this server, so sign-ins are off and say why.
  await page.goto(`${base()}/app/connections`);
  const sections = page.getByRole("tablist", { name: "Connection Sections" });
  await expect(sections.getByRole("tab")).toHaveText([/^Booking Tools/, /^CRM/, /^Calendar/, /^Notices/, /^Payments/, /^Meetings/]);
  await expect(sections.getByRole("tab", { name: /^Booking Tools/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Sign in with Zoho Bookings" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Sign in with Acuity Scheduling" })).toBeDisabled();
  await expect(page.getByRole("heading", { name: "Booking Tools That Work" })).toBeVisible();
  // Every tool shows its logo, an SVG wherever the maker publishes one.
  for (const img of await page.locator("main img, #main img").all()) {
    expect(await img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), (await img.getAttribute("src")) ?? "logo").toBe(true);
  }
  await sections.getByRole("tab", { name: /^CRM/ }).click();
  await expect(page).toHaveURL(/section=crm$/);
  const hubspot = page.getByRole("button", { name: "Sign in with HubSpot" });
  await expect(hubspot).toBeDisabled();
  await expect(page.getByText("Not set up on this server yet").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in with Zoho Bookings" })).toHaveCount(0);
  await sections.getByRole("tab", { name: /^Payments/ }).click();
  await expect(page.getByRole("button", { name: "Sign in with Stripe" })).toBeDisabled();
  await page.reload();
  await expect(sections.getByRole("tab", { name: /^Payments/ })).toHaveAttribute("aria-selected", "true");
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `connections at ${width}`).toBeLessThanOrEqual(0);
    if (shots) await page.screenshot({ path: `${shots}/connections-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  if (shots) await shot(page, `${shots}/connections-1440.png`);

  // Settings: theme, corners, scale and font apply at once and stick across a reload; reset brings Night back.
  await page.goto(`${base()}/app/settings?tab=appearance`);
  const html = page.locator("html");
  const group = (name: string) => page.getByRole("group", { name });
  // The right column ends level with Font: no empty space under Random and Reset.
  const bottom = async (l: ReturnType<typeof page.locator>) => {
    const box = await l.boundingBox();
    return box ? box.y + box.height : 0;
  };
  const fontEnd = await bottom(group("Font").getByRole("button").last());
  expect(Math.abs((await bottom(page.getByRole("button", { name: "Reset to Default" }))) - fontEnd)).toBeLessThanOrEqual(1);
  await group("Theme").getByRole("button", { name: "Paper" }).click();
  await expect(html).toHaveAttribute("data-pw-theme", "paper");
  await expect(html).toHaveAttribute("data-pw-mode", "light");
  await group("Corners").getByRole("button", { name: "XL" }).click();
  await expect(html).toHaveAttribute("data-pw-radius", "xl");
  const corner = () => page.getByRole("button", { name: "Reset to Default" }).evaluate((b) => getComputedStyle(b).borderTopLeftRadius);
  expect(await corner()).toBe("12px");
  await group("Scale").getByRole("button", { name: "LG" }).click();
  await group("Font").getByRole("button", { name: "Inter" }).click();
  await group("Accent").getByRole("button", { name: "Teal" }).click();
  await page.reload();
  await expect(html).toHaveAttribute("data-pw-theme", "paper");
  await expect(html).toHaveAttribute("data-pw-radius", "xl");
  await expect(html).toHaveAttribute("data-pw-size", "lg");
  await expect(html).toHaveAttribute("data-pw-font", "inter");
  await expect(html).toHaveAttribute("data-pw-accent", "teal");
  expect(await page.locator("body").evaluate((b) => getComputedStyle(b).fontFamily)).toMatch(/Inter/);
  if (shots) await shot(page, `${shots}/settings-paper.png`);
  await page.getByRole("button", { name: "Reset to Default" }).click();
  await expect(html).toHaveAttribute("data-pw-theme", "night");
  await expect(html).not.toHaveAttribute("data-pw-radius", /.*/);

  // Customize from the user menu: the sidebar style is drawn by the server after a reload.
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Customize" }).click();
  const sheet = page.getByRole("dialog", { name: "Customize" });
  await sheet.getByRole("group", { name: "Theme" }).getByRole("button", { name: "Slate" }).click();
  await sheet.getByRole("group", { name: "Sidebar" }).getByRole("button", { name: "Floating" }).click();
  await expect(html).toHaveAttribute("data-pw-theme", "slate");
  await expect(page.locator('[data-slot="sidebar"][data-variant="floating"]')).toHaveCount(1);
  if (shots) await shot(page, `${shots}/customize-sheet.png`);
  await page.keyboard.press("Escape");
  // On a phone the same panel fills the screen and nothing scrolls sideways.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Show or hide the sidebar" }).click();
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Customize" }).click();
  await expect(sheet.getByRole("group", { name: "Corners" })).toBeVisible();
  await expect(sheet.getByRole("group", { name: "Sidebar" })).toBeHidden();
  expect(await sheet.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
  if (shots) {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${shots}/customize-390.png` });
  }
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await expect(page.locator('[data-slot="sidebar"][data-variant="floating"]')).toHaveCount(1);
  await expect(html).toHaveAttribute("data-pw-theme", "slate");
  await page.goto(`${base()}/app/settings?tab=appearance`);
  await page.getByRole("button", { name: "Reset to Default" }).click();
  await expect(page.locator('[data-slot="sidebar"][data-variant="inset"]')).toHaveCount(1);

  // Sign out from the user menu.
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL(`${base()}/sign-in`);
  await page.goto(`${base()}/app`);
  await expect(page).toHaveURL(`${base()}/sign-in`);

  // Signing in again goes straight to the app: setup happens once.
  const firstCode = await codeFor(email);
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  let code = firstCode;
  for (let i = 0; i < 100 && code === firstCode; i++) {
    await page.waitForTimeout(100);
    code = await codeFor(email);
  }
  await page.getByLabel("Sign-in code").fill(code);
  await page.waitForURL(`${base()}/app`);
  await expect(page.locator("h1").first()).toHaveText(APP_PAGES[0]!.heading);

  expect(errors).toEqual([]);
});
