import { expect, type Locator, type Page, test } from "@playwright/test";
import { base, seedPastCall, signUp } from "./helpers";

/** The agency the stand-in server signs every page with. */
const FROM = "Deals Agency";
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/look-${name}.png`, fullPage: true });
};
const background = (l: Locator) => l.evaluate((el) => getComputedStyle(el).backgroundColor);

test("an owner sets the agency's logo, colors and contact, and the prospect's page has them", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const company = `Look Agency ${Date.now()}`;
  await signUp(page, `look-${Date.now()}@agency.example`, company);
  await seedPastCall(company);

  // The page works before any of it is set: their initial, their name, the usual colours.
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("button", { name: "Write The Follow-Up Page" }).click();
  await page.getByRole("button", { name: "Approve And Open My Email" }).click();
  await expect(page.getByText("Not opened yet.")).toBeVisible();
  const link = (await page.getByRole("link", { name: "Open The Page" }).getAttribute("href"))!;
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(link);
  const top = p.getByRole("main").locator("header");
  await expect(top.getByText(FROM)).toBeVisible();
  await expect(top.getByRole("link")).toHaveCount(0);
  expect(await background(top)).toBe("rgb(11, 85, 99)");

  // From the website first. Nothing is saved until the owner says so.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/settings?tab=page`);
  const preview = page.getByRole("figure", { name: "Preview" });
  await page.getByRole("button", { name: "Use My Website's Logo And Colors" }).click();
  await expect(page.getByText("This is the logo and colors from your website. Save to use it.")).toBeVisible();
  await expect(page.getByLabel("Main Color", { exact: true })).toHaveValue("#1d4ed8");
  await expect(preview.getByRole("img", { name: company })).toBeVisible();
  // A white logo gets a dark plate, or nobody would see it.
  expect(await background(preview.getByRole("img", { name: company }).locator(".."))).toBe("rgb(22, 33, 31)");
  expect(await background(preview.locator("> div").first())).toBe("rgb(29, 78, 216)");
  await page.getByLabel("Contact Name").fill("Sam Reed");
  await page.getByLabel("Contact Email").fill("sam@agency.example");
  await expect(preview.getByRole("link", { name: "sam@agency.example" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
  await shot(page, "settings");

  await page.getByLabel("Main Color", { exact: true }).fill("blue");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Write each color like #0b5563.")).toBeVisible();
  await page.getByLabel("Main Color", { exact: true }).fill("#1d4ed8");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved. Every page you have sent shows it too.")).toBeVisible();

  await p.reload();
  await expect(top.getByRole("img", { name: FROM })).toBeVisible();
  await expect(top.getByRole("link", { name: "sam@agency.example" })).toHaveAttribute("href", "mailto:sam@agency.example");
  expect(await background(top)).toBe("rgb(29, 78, 216)");
  await shot(p, "page-1440");

  // A picture of their own, and a pale colour that white text would vanish on.
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 1200;
    const x = c.getContext("2d")!;
    x.fillStyle = "#7c3aed";
    x.fillRect(0, 0, 1200, 1200);
    return c.toDataURL("image/png").split(",")[1]!;
  });
  await page.getByLabel("Logo File").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  // A square logo has no room for the name, so the name stays beside it.
  await expect(preview.getByText(company)).toBeVisible();
  await page.getByLabel("Main Color", { exact: true }).fill("#fde68a");
  await page.getByLabel("Highlight Color", { exact: true }).fill("#fef3c7");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved. Every page you have sent shows it too.")).toBeVisible();
  await page.getByLabel("Logo File").setInputFiles({ name: "notes.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await expect(page.getByText("That file could not be opened as a picture.")).toBeVisible();

  await p.setViewportSize({ width: 360, height: 800 });
  await p.reload();
  await expect(top.getByText(FROM)).toBeVisible();
  expect(await top.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(22, 33, 31)");
  expect(await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  await shot(p, "pale-360");
  expect(errors).toEqual([]);
});
