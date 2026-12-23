import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

test("an owner picks a booking tool, makes its address and maps a test booking", async ({ page, context }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const stamp = Date.now();
  await signUp(page, `hook-${stamp}@agency.example`, `Hook Agency ${stamp}`);

  await page.goto(`${base()}/app/connections`);
  const shot = async (name: string) => {
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${name}.png`, fullPage: true });
  };
  await shot("booking-pick-1440");
  // A tool Prepwon has no reader for: making its address saves it as the company's tool.
  const pick = page.getByRole("list", { name: "Booking Tools" });
  await pick.getByRole("button", { name: "Another Tool" }).click();
  const panel = page.getByRole("region", { name: "Another Tool" });
  await expect(panel.getByText("Not Connected")).toBeVisible();
  await panel.getByRole("button", { name: "Make Webhook Address" }).click();
  await expect(panel.getByLabel("Webhook Address")).toHaveValue(/\/orgs\/[^/]+\/bookings\?key=.{20,}$/);
  await expect(panel.getByText("Waiting For A Booking")).toBeVisible();
  await panel.getByRole("button", { name: "Copy" }).click();
  await expect(panel.getByRole("button", { name: "Copied" })).toBeVisible();

  // The test booking lacks a website and start time: the owner maps them.
  await expect(panel.getByText("Not booked yet. Missing: Website, Start Time.")).toBeVisible();
  await expect(panel.getByLabel("Email")).toHaveValue("guest.email");
  await expect(panel.getByLabel("Meeting Link")).toHaveValue("booking.meeting");
  await shot("booking-mapping-1440");
  await panel.getByLabel("Website").selectOption("answers.business_site");
  await panel.getByLabel("Start Time").selectOption("booking.when");
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect(panel.getByText("Saved. The test booking is now a booking")).toBeVisible();
  await expect(panel.getByText("Booked", { exact: true })).toBeVisible();
  await expect(panel.getByText("Connected", { exact: true })).toBeVisible();
  await expect(panel.getByLabel("Website")).toHaveValue("answers.business_site");

  // The page opens on the tool in use; another tool starts clean, with its own steps and signing secret.
  await page.reload();
  await expect(panel.getByRole("button", { name: "Make A New Address" })).toBeVisible();
  await panel.getByRole("button", { name: "All Tools" }).click();
  await pick.getByRole("button", { name: "Cal.com" }).click();
  const cal = page.getByRole("region", { name: "Cal.com" });
  await expect(cal.getByText("No booking has arrived yet.")).toBeVisible();
  await cal.getByRole("button", { name: "Make Webhook Address" }).click();
  await expect(cal.getByLabel("Webhook Address")).toHaveValue(/key=/);
  await expect(cal.getByRole("list", { name: "Booking Fields" })).toHaveCount(0);
  await cal.getByLabel("Signing Secret").fill("calcom-signing-secret");
  await cal.getByRole("button", { name: "Save Secret" }).click();
  await expect(cal.getByText("Deliveries without a matching signature are refused.")).toBeVisible();
  await expect(cal.getByLabel("Signing Secret")).toHaveAttribute("placeholder", /^Saved/);
  await expect(cal.getByLabel("Signing Secret")).toHaveValue("");
  await shot("booking-calcom-1440");

  // Phones: the steps fit with no sideways scroll.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  await shot("booking-calcom-390");
  expect(errors).toEqual([]);
});
