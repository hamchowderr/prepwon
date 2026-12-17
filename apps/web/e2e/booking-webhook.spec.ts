import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

test("an owner makes the booking webhook address and maps a test booking", async ({ page, context }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const stamp = Date.now();
  await signUp(page, `hook-${stamp}@agency.example`, `Hook Agency ${stamp}`);

  await page.goto(`${base()}/app/connections`);
  const panel = page.getByRole("region", { name: "Bookings" });
  await panel.getByRole("button", { name: "Make Webhook Address" }).click();
  const address = panel.getByLabel("Webhook Address");
  await expect(address).toHaveValue(/\/orgs\/[^/]+\/bookings\?key=.{20,}$/);
  await panel.getByRole("button", { name: "Copy" }).click();
  await expect(panel.getByRole("button", { name: "Copied" })).toBeVisible();

  // Send A Test: the last delivery lacks a website and start time, so it is not booked yet.
  await expect(panel.getByText("Missing Fields")).toBeVisible();
  await expect(panel.getByText("Not booked yet. Missing: Website, Start Time.")).toBeVisible();
  await expect(panel.getByLabel("Email")).toHaveValue("guest.email");
  await expect(panel.getByLabel("Meeting Link")).toHaveValue("booking.meeting");

  // A tool without a ready-made reader: the owner maps the fields.
  await panel.getByLabel("Booking Tool").selectOption({ label: "Another Tool" });
  await panel.getByLabel("Website").selectOption("answers.business_site");
  await panel.getByLabel("Start Time").selectOption("booking.when");
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect(panel.getByText("Saved. The test booking is now a booking")).toBeVisible();
  await expect(panel.getByText("Booked", { exact: true })).toBeVisible();
  await expect(panel.getByLabel("Booking Tool")).toHaveValue("other");
  await expect(panel.getByLabel("Website")).toHaveValue("answers.business_site");

  // A tool with a ready-made reader: setup steps and its signing secret instead of a mapping.
  await panel.getByLabel("Booking Tool").selectOption({ label: "Cal.com" });
  await expect(panel.getByText("Set Up In Cal.com")).toBeVisible();
  await expect(panel.getByRole("list", { name: "Booking Fields" })).toHaveCount(0);
  await expect(panel.getByText("Prepwon reads Cal.com bookings by itself")).toBeVisible();
  await panel.getByLabel("Signing Secret").fill("calcom-signing-secret");
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect(panel.getByText("Deliveries without a matching signature are refused.")).toBeVisible();
  await expect(panel.getByLabel("Signing Secret")).toHaveAttribute("placeholder", /^Saved/);
  await expect(panel.getByLabel("Signing Secret")).toHaveValue("");

  // Phones: the mapping rows fit with no sideways scroll.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/booking-webhook-390.png`, fullPage: true });
  expect(errors).toEqual([]);
});
