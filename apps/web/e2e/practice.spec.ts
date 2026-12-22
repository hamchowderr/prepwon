import { expect, type Page, test } from "@playwright/test";
import { base, seedBooking, signUp } from "./helpers";

const noSideScroll = () => document.documentElement.scrollWidth <= window.innerWidth;

async function ready(page: Page, name = "Practice Agency") {
  const company = `${name} ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  await signUp(page, `practice-${Date.now()}-${Math.floor(Math.random() * 1e6)}@agency.example`, company);
  await seedBooking(company);
}

test("a rep practices a booked call from its report", async ({ page }) => {
  await ready(page);
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("link", { name: "Practice This Call" }).click();
  await expect(page.getByRole("heading", { name: "Dana Ortiz" })).toBeVisible();

  // The notice comes before the call, and the report's questions sit beside it.
  await expect(page.getByText("You talk to an AI playing the owner. The call is recorded")).toBeVisible();
  await expect(page.getByText("When you are on a roof and the phone rings, what happens to that call?")).toBeVisible();
  await expect(page.getByText("About how many enquiries do you get in a month?")).toBeVisible();

  await page.getByRole("button", { name: "Start The Call" }).click();
  await expect(page.getByRole("status")).toHaveText("On The Call");
  await expect(page.getByRole("timer")).toHaveText("0:01");
  await page.getByRole("button", { name: "Mute" }).click();
  await expect(page.getByRole("status")).toHaveText("You Are Muted");
  await page.getByRole("button", { name: "Unmute" }).click();

  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(noSideScroll), `on the call at ${width}px`).toBe(true);
  }
  await page.getByRole("button", { name: "End Call" }).click();
  await expect(page.getByRole("status")).toContainText("Call ended after 0:0");

  await page.getByRole("button", { name: "Practice Again" }).click();
  await expect(page.getByRole("status")).toHaveText("On The Call");
});

test("hanging up while it rings goes back to the start, with no error", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await ready(page);
  await page.goto(`${base()}/app/practice/bk1?voice=ringing`);
  expect(await page.evaluate(noSideScroll)).toBe(true);
  await page.getByRole("button", { name: "Start The Call" }).click();
  await expect(page.getByRole("status")).toHaveText("Ringing…");
  await page.getByRole("button", { name: "End Call" }).click();
  await expect(page.getByRole("button", { name: "Start The Call" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

test("a blocked microphone says what to do, and works once allowed", async ({ page }) => {
  await ready(page);
  await page.goto(`${base()}/app/practice/bk1?voice=blocked`);
  await page.getByRole("button", { name: "Start The Call" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Your browser is blocking the microphone");
  await page.getByRole("button", { name: "Try The Microphone Again" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("On The Call");
});

test("a call that does not connect can be tried again", async ({ page }) => {
  await ready(page);
  await page.goto(`${base()}/app/practice/bk1?voice=down`);
  await page.getByRole("button", { name: "Start The Call" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("The call did not connect.");
  await expect(page.getByRole("button", { name: "Start The Call" })).toBeEnabled();
});

test("a reached monthly cap says when practice is back", async ({ page }) => {
  await ready(page, "Capped Agency");
  await page.route("**/api/practice/bk1", (route) =>
    route.fulfill({ status: 429, json: { error: "cap_reached", message: "Your company used its 60 practice minutes for this month, so practice calls pause until January 1." } }),
  );
  await page.goto(`${base()}/app/practice/bk1`);
  await page.getByRole("button", { name: "Start The Call" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("practice calls pause until January 1");
});
