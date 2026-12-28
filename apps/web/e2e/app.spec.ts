import { mkdirSync, readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";

const base = () => process.env.BASE_URL!;

const APP_PAGES: { path: string; heading: RegExp; real?: boolean }[] = [
  { path: "/app", heading: /^Get Your First Report$/ },
  { path: "/app/calls", heading: /Bright Smile Ortho/ },
  { path: "/app/report", heading: /Ridge Flooring/ },
  { path: "/app/deals", heading: /^Deals$/ },
  { path: "/app/first-clients", heading: /^Find Your First Client$/ },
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
  for (const path of ["/app", "/app/setup"]) {
    await page.goto(base() + path);
    await expect(page).toHaveURL(`${base()}/sign-in`);
  }
});

test("a link to an app page opens that page after sign-in", async ({ page }) => {
  await ownAddress(page);
  const email = `link-${Date.now()}@sample.example`;
  await signIn(page, email, "sample.example");
  await page.getByLabel("Company name").fill("Link Agency");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/\/app\/setup\/services/);
  await page.context().clearCookies();
  await page.goto(`${base()}/app/connections?open=hubspot`);
  await expect(page).toHaveURL(`${base()}/sign-in?next=${encodeURIComponent("/app/connections?open=hubspot")}`);
  const before = await codeFor(email);
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect.poll(() => codeFor(email)).not.toBe(before);
  await page.getByLabel("Sign-in code").fill(await codeFor(email));
  await page.waitForURL(`${base()}/app/connections?open=hubspot`);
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

  await expect(page.getByRole("heading", { name: "Confirm Your Company" })).toBeVisible();
  await expect(page.getByText("Website: sample.example")).toBeVisible();
  await page.getByLabel("Company name").fill("");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Enter your company's name.")).toBeVisible();
  await page.getByLabel("Company name").fill("Sample Company");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(`${base()}/app/setup/services`);
  await page.goto(`${base()}/app`);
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
    // Playbooks shows the real library; the other pages show their samples.
    if (real) await expect(page.getByText("No Calls Live Right Now")).toBeVisible();
    else if (path !== "/app") await expect(page.getByText("Sample", { exact: false }).first()).toBeVisible();
    if (shots) await shot(page, `${shots}/${path === "/app" ? "home" : path.split("/").pop()}.png`);
  }

  // Connections: every tool this server can connect, grouped, each with its state and its own page.
  await page.goto(`${base()}/app/connections`);
  const cards = (group: string) => page.getByRole("region", { name: new RegExp(`^${group}`) }).getByRole("link");
  for (const [group, count] of [["Calendar", 2], ["Payments", 1], ["CRM", 4], ["Channels", 4]] as const) await expect(cards(group)).toHaveCount(count);
  await expect(cards("CRM")).toHaveText([/^FluentCRM/, /^GoHighLevel/, /^HubSpot/, /^Salesforce/]);
  await expect(page.locator("main")).not.toContainText(/Not set up|own calendar|Booking Tool|Calendly/);
  // Every tool shows its logo, an SVG wherever the maker publishes one.
  for (const img of await page.locator("main img, #main img").all()) {
    expect(await img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), (await img.getAttribute("src")) ?? "logo").toBe(true);
  }
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `connections at ${width}`).toBeLessThanOrEqual(0);
    if (shots) await page.screenshot({ path: `${shots}/connections-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  // Each group has its own row, so a payment tool never reads as a calendar.
  const edges = await Promise.all(["Calendar", "Payments", "CRM", "Channels"].map((g) => page.getByRole("region", { name: new RegExp(`^${g}`) }).boundingBox()));
  for (let i = 1; i < edges.length; i++) expect(edges[i]!.y).toBeGreaterThanOrEqual(edges[i - 1]!.y + edges[i - 1]!.height);
  // Every card is the same size: one alone in its group never stretches across the page.
  const widths = await page.locator('main [role="listitem"], #main [role="listitem"]').evaluateAll((all) => all.map((c) => Math.round(c.getBoundingClientRect().width)));
  expect(widths).toHaveLength(11);
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
  expect(widths[0]).toBeLessThan(400);
  if (shots) await shot(page, `${shots}/connections-1440.png`);
  // Each sign-in opens the tool's own page, comes back connected, and can be undone there.
  for (const [group, name] of [["CRM", "HubSpot"], ["Payments", "Stripe"]] as const) {
    await cards(group).filter({ hasText: name }).click();
    const panel = page.getByRole("region", { name });
    await panel.getByRole("button", { name: `Connect ${name}` }).click();
    await expect(page.getByRole("status").filter({ hasText: `${name} is connected.` })).toBeVisible();
    if (shots) await page.screenshot({ path: `${shots}/connection-${name}.png` });
    await page.getByRole("link", { name: "All Connections" }).click();
    await expect(cards(group).filter({ hasText: name })).toHaveText(`${name}Connected`);
    await cards(group).filter({ hasText: name }).click();
    await panel.getByRole("button", { name: "Disconnect" }).click();
    await expect(panel.getByText("Not Connected")).toBeVisible();
    await page.getByRole("link", { name: "All Connections" }).click();
  }

  // GoHighLevel: an agency with several sub-accounts is connected only once an owner picks one, by name.
  await cards("CRM").filter({ hasText: "GoHighLevel" }).click();
  const ghl = page.getByRole("region", { name: "GoHighLevel" });
  await ghl.getByRole("button", { name: "Connect GoHighLevel" }).click();
  await expect(ghl.getByText("Needs Attention")).toBeVisible();
  await expect(ghl.getByText("Choose the sub-account Prepwon should use.")).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/connection-GoHighLevel-choose.png` });
  const pick = async (name: string) => {
    await ghl.getByRole("combobox", { name: "Sub-Account" }).click();
    await page.getByRole("option", { name }).click();
    await ghl.getByRole("button", { name: "Use This Sub-Account" }).click();
    await expect(ghl.getByText(`Sub-Account: ${name}`)).toBeVisible();
  };
  await pick("North Office (Roofing, HVAC)");
  await expect(ghl.getByText("Connected", { exact: true })).toBeVisible();
  await pick("South Office");
  if (shots) await page.screenshot({ path: `${shots}/connection-GoHighLevel.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), "GoHighLevel at 390").toBeLessThanOrEqual(0);
  if (shots) await page.screenshot({ path: `${shots}/connection-GoHighLevel-390.png` });
  await page.setViewportSize({ width: 1440, height: 900 });
  await ghl.getByRole("button", { name: "Disconnect" }).click();
  await expect(ghl.getByText("Not Connected")).toBeVisible();

  // Settings: every Customize option applies at once, across the app, and sticks across a reload.
  await page.goto(`${base()}/app/settings?tab=appearance`);
  const html = page.locator("html");
  const cssVar = (name: string) => html.evaluate((h, n) => h.style.getPropertyValue(n), name);
  const group = (name: string, scope: Page | Locator = page) => scope.getByRole("radiogroup", { name, exact: true });
  // Settings lays every option open; the header's panel holds the same ones in menus.
  const choose = (label: string, option: string) => group(label).getByRole("radio", { name: option, exact: true }).click();
  const resetButton = page.getByRole("button", { name: "Reset to Default" });
  // Two even columns: Random and Reset end level with Chart Colors, the last setting on the left.
  const bottom = async (l: Locator) => {
    const box = await l.boundingBox();
    return box ? box.y + box.height : 0;
  };
  expect(Math.abs((await bottom(resetButton)) - (await bottom(group("Chart Colors"))))).toBeLessThanOrEqual(1);

  await choose("Theme Preset", "Slate");
  await expect(html).toHaveAttribute("data-pw-preset", "slate");
  expect(await cssVar("--pw-bg")).toBe("#0f1419");
  await choose("Theme Color", "Teal");
  await expect(html).toHaveAttribute("data-pw-color", "teal");
  expect(await cssVar("--pw-accent")).toBe("oklch(60% 0.118 184.704)");
  await choose("Chart Colors", "Violet");
  await expect(html).toHaveAttribute("data-pw-chart", "violet");
  await choose("Font", "Inter");
  await choose("Display Font", "Outfit");
  await group("Scale").getByRole("radio", { name: "LG" }).click();
  await group("Radius").getByRole("radio", { name: "XL" }).click();
  await group("Color Mode").getByRole("radio", { name: "Light" }).click();
  await expect(html).toHaveAttribute("data-pw-mode", "light");
  expect(await cssVar("--pw-bg")).toBe("#f5f7fa");
  const applied = async () => {
    await expect(html).toHaveAttribute("data-pw-preset", "slate");
    await expect(html).toHaveAttribute("data-pw-mode", "light");
    await expect(html).toHaveAttribute("data-pw-color", "teal");
    await expect(html).toHaveAttribute("data-pw-radius", "xl");
    await expect(html).toHaveAttribute("data-pw-scale", "lg");
    // Font, display font, scale and radius reach the page itself.
    expect(await page.locator("body").evaluate((b) => getComputedStyle(b).fontFamily)).toMatch(/Inter/);
    expect(await page.locator("h1").first().evaluate((h) => getComputedStyle(h).fontFamily)).toMatch(/Outfit/);
    expect(await resetButton.evaluate((b) => getComputedStyle(b).fontSize)).toBe("16px");
    expect(await resetButton.evaluate((b) => getComputedStyle(b).borderTopLeftRadius)).toBe("14.4px");
  };
  await applied();
  await page.reload();
  await applied();
  if (shots) await shot(page, `${shots}/settings-appearance-custom.png`);
  // Chart colours colour the usage meters.
  await page.getByRole("tab", { name: "Account And Team" }).click();
  const meter = page.locator('[data-slot="progress-indicator"]').first();
  expect(
    await meter.evaluate((m) => {
      const probe = document.createElement("span");
      probe.style.background = "oklch(54.1% 0.281 293.009)";
      document.body.append(probe);
      const want = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return getComputedStyle(m).backgroundColor === want;
    }),
  ).toBe(true);
  await page.getByRole("tab", { name: "Appearance" }).click();

  // The header switches light and dark; a new preset starts from the defaults but keeps the mode.
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(html).toHaveAttribute("data-pw-mode", "dark");
  await choose("Theme Preset", "Forest");
  await expect(html).toHaveAttribute("data-pw-preset", "forest");
  await expect(html).toHaveAttribute("data-pw-mode", "dark");
  await expect(html).not.toHaveAttribute("data-pw-color", /.*/);
  await expect(html).not.toHaveAttribute("data-pw-radius", /.*/);
  await expect(html).not.toHaveAttribute("data-pw-font", /.*/);
  await resetButton.click();
  await expect(html).toHaveAttribute("data-pw-preset", "default");
  expect(await cssVar("--pw-bg")).toBe("#12131f");

  // The palette button in the header opens the panel beside the page, with nothing over it.
  await page.getByRole("button", { name: "Customize" }).click();
  const panel = page.getByRole("dialog", { name: "Customize" });
  await panel.getByRole("combobox", { name: "Theme Preset" }).click();
  await page.getByRole("option", { name: "Ocean", exact: true }).click();
  await expect(html).toHaveAttribute("data-pw-preset", "ocean");
  await expect(group("Theme Preset").getByRole("radio", { name: "Ocean" })).toHaveAttribute("aria-checked", "true");
  await group("Sidebar Variant", panel).getByRole("radio", { name: "Floating" }).click();
  await expect(page.locator('[data-slot="sidebar"][data-variant="floating"]')).toHaveCount(1);
  await group("Content Layout", panel).getByRole("radio", { name: "Centered" }).click();
  await expect(html).toHaveAttribute("data-pw-layout", "centered");
  await expect(page.locator('[data-slot="sheet-overlay"]')).toHaveCount(0);
  const shell = page.locator('[data-slot="sidebar"][data-state]');
  await group("Sidebar Collapse", panel).getByRole("radio", { name: "Icon" }).click();
  await expect(shell).toHaveAttribute("data-state", "collapsed");
  await expect(shell).toHaveAttribute("data-collapsible", "icon");
  await expect(group("Sidebar Collapse", panel).getByRole("radio", { name: "Icon" })).toHaveAttribute("aria-checked", "true");
  await group("Sidebar Collapse", panel).getByRole("radio", { name: "Expanded" }).click();
  await expect(shell).toHaveAttribute("data-state", "expanded");
  if (shots) await shot(page, `${shots}/customize-panel.png`);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  // On a phone the panel opens from the user menu, fills the screen and nothing scrolls sideways.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Show or hide the sidebar" }).click();
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Customize" }).click();
  await expect(group("Radius", panel)).toBeVisible();
  await expect(group("Sidebar Variant", panel)).toBeHidden();
  expect(await panel.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  if (shots) {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${shots}/customize-390.png` });
  }
  // The panel fills a phone screen, so it has its own close button.
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await expect(page.locator('[data-slot="sidebar"][data-variant="floating"]')).toHaveCount(1);
  await expect(html).toHaveAttribute("data-pw-layout", "centered");
  await page.goto(`${base()}/app/settings?tab=appearance`);
  await resetButton.click();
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
