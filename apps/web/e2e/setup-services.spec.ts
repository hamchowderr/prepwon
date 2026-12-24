import { expect, test } from "@playwright/test";
import { base, codeFor, signUp } from "./helpers";

test("setup reads the website, and the owner keeps, edits or drops what it found", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const stamp = Date.now();
  // The first read fails in the stub: skipping it still opens the app.
  await signUp(page, `sells-${stamp}@agency.example`, `Sells Agency ${stamp}`);

  await page.goto(`${base()}/app/settings`);
  await page.getByRole("link", { name: "Read Your Website Again" }).click();
  await page.waitForURL(`${base()}/app/setup/services?from=settings`);
  // Opened on its own, it is not a step of setup.
  await expect(page.getByRole("list", { name: "Setup steps" })).toHaveCount(0);
  const form = page.getByRole("form", { name: "What you sell" });
  const retry = page.getByRole("button", { name: "Try Again" });
  await expect(form.or(retry)).toBeVisible();
  if (await retry.isVisible()) {
    await expect(page.getByRole("alert").filter({ hasText: "couldn't read your website" })).toBeVisible();
    await retry.click();
  }
  await expect(form.getByLabel("What Your Company Does")).toHaveValue("We build booking and follow-up systems.");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/setup-services.png`, fullPage: true });

  // A draft nobody approved is still there after a reload.
  await page.reload();
  await expect(form.getByRole("button", { name: "Save And Add 3 Services" })).toBeVisible();

  await form.getByRole("button", { name: /^Edit / }).first().click();
  await form.getByLabel("Name of service 1").fill("");
  await form.getByRole("button", { name: "Save And Add 3 Services" }).click();
  await expect(page.getByText("Give each service you keep a name", { exact: false })).toBeVisible();
  await form.getByLabel("Name of service 1").fill("Text Back");
  await form.getByRole("switch", { name: "Keep Website Design" }).click();
  await expect(form.getByRole("button", { name: "Edit Website Design" })).toBeDisabled();

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/setup-services-phone.png`, fullPage: true });

  await form.getByRole("button", { name: "Save And Add 2 Services" }).click();
  await page.waitForURL(`${base()}/app/playbooks`);
  expect(errors).toEqual([]);
});

test("a new owner goes from company to calendar, and is not asked for the website they signed up with", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const stamp = Date.now();
  const email = `guided-${stamp}@agency.example`;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.77.${stamp % 250}.5` });
  const joined = await page.request.post(`${base()}/api/waitlist`, { data: { email, website: "https://guided.example/" } });
  expect(joined.ok()).toBe(true);
  const phone = async (name: string) => {
    const dir = process.env.SHOTS_DIR;
    if (dir) await page.screenshot({ path: `${dir}/guided-${name}.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(390);
    if (dir) await page.screenshot({ path: `${dir}/guided-${name}-phone.png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollHeight), name).toBeLessThanOrEqual(900);
  };
  const step = page.getByRole("list", { name: "Setup steps" }).locator("[aria-current=step]");
  await page.setViewportSize({ width: 1440, height: 900 });

  // The approval email's link carries only the email.
  await page.goto(`${base()}/sign-in?email=${encodeURIComponent(email)}`);
  await page.getByLabel("Sign-in code").fill(await codeFor(email));
  await page.waitForURL(/\/app\/setup$/);
  await expect(step).toHaveText("Company");
  await expect(page.getByText("Website: guided.example")).toBeVisible();
  await expect(page.getByLabel("Your company's website")).toHaveCount(0);
  await expect(page.getByLabel("Company name")).toHaveValue("Guided");
  await phone("1-company");
  await page.getByRole("button", { name: "Change website" }).click();
  await expect(page.getByLabel("Your company's website")).toHaveValue("guided.example");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.waitForURL(`${base()}/app/setup/services`);
  await expect(step).toHaveText("Services");
  // The stub's first read of a website fails, and may already have been retried by the page.
  const retry = page.getByRole("button", { name: "Try Again" });
  const save = page.getByRole("button", { name: "Save And Add 3 Services" });
  await expect(save.or(retry)).toBeVisible();
  if (await retry.isVisible()) await retry.click();
  await expect(save).toBeVisible();
  await phone("2-services");
  await save.click();

  await page.waitForURL(`${base()}/app/setup/industries`);
  await expect(step).toHaveText("Industries");
  await page.getByRole("checkbox", { name: "Roofing" }).check();
  await page.getByRole("checkbox", { name: "HVAC" }).check();
  await phone("3-industries");
  await page.getByRole("button", { name: "Save And Continue" }).click();

  await page.waitForURL(`${base()}/app/setup/calendar`);
  await expect(step).toHaveText("Calendar");
  await phone("4-calendar");
  await page.goto(`${base()}/app/setup/calendar?calendar=failed`);
  await expect(page.getByText("The calendar sign-in did not start.", { exact: false })).toBeVisible();
  // An industry already added stays added.
  await page.goto(`${base()}/app/setup/industries`);
  await expect(page.getByRole("checkbox", { name: "Roofing" })).toBeDisabled();
  await page.getByRole("link", { name: "Skip For Now" }).click();
  await page.getByRole("button", { name: "Connect Google Calendar" }).click();
  await page.waitForURL(/\/app\/calendar\?calendar=connected/);

  await page.goto(`${base()}/app/setup/calendar`);
  await page.getByRole("link", { name: "Open Prepwon" }).click();
  await page.waitForURL(`${base()}/app`);
  await page.goto(`${base()}/app/playbooks`);
  await expect(page.getByRole("list", { name: "Your industries" }).getByRole("button")).toHaveText([/HVAC/, /Roofing/]);
  expect(errors).toEqual([]);
});
