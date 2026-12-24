import { expect, test } from "@playwright/test";
import { base, inviteFor, signUp } from "./helpers";

test("an admin approves a waitlist sign-up, who gets the sign-in email", async ({ page, request }) => {
  test.setTimeout(90_000);
  const stamp = Date.now();
  const waiting = `wait-${stamp}@agency.example`;
  const declined = `no-${stamp}@agency.example`;
  const direct = `direct-${stamp}@agency.example`;
  const answers = { builds: "automation-ai-agency", calls: "21+", crm: "hubspot" };
  for (const email of [waiting, declined]) {
    expect((await request.post(`${base()}/api/waitlist`, { data: { email, website: "agency.example", ...answers } })).ok()).toBe(true);
  }

  await signUp(page, "beta-admin@agency.example", `Beta Admin ${stamp}`);
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Beta Waitlist" }).click();
  await page.waitForURL(`${base()}/app/admin/beta`);
  await expect(page.getByRole("heading", { name: "Beta Waitlist", level: 1 })).toBeVisible();

  const list = page.getByRole("list", { name: "Waiting" });
  // The newest are at the end of the line. Other tests join too, so theirs may be on the page before.
  const find = async (email: string) => {
    await page.goto(`${base()}/app/admin/beta?waiting=999`);
    while (!(await list.getByText(email).count())) await page.getByRole("link", { name: "Previous Page" }).click();
  };
  expect(await list.getByRole("listitem").count()).toBeLessThanOrEqual(6);
  await expect(list.getByLabel("Place 1")).toHaveText("#1");
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight), "page fits a laptop").toBeLessThanOrEqual(900);
  await find(waiting);
  // The beta form's answers show beside each person.
  await expect(list.locator("li", { hasText: waiting }).getByTestId("beta-answers")).toHaveText(
    "Automation & AI Agency · 21+ Calls a Month · HubSpot",
  );
  // People are listed by place in line, with the next batch one click away.
  // (Pressing it here would let in other tests' sign-ups; letInNext has unit tests.)
  await expect(page.getByRole("button", { name: /^Let In Next \d+$/ })).toBeVisible();
  await page.getByRole("button", { name: `Approve ${waiting}` }).click();
  await expect(page.getByRole("status")).toHaveText(`${waiting} can sign in now. We emailed them the link.`);
  const decided = page.getByRole("button", { name: "Past Decisions" });
  await decided.click();
  await expect(page.getByRole("list", { name: "Approved" })).toContainText(waiting);
  await page.keyboard.press("Escape");
  expect((await inviteFor(waiting)).text).toContain(`/sign-in?email=${encodeURIComponent(waiting)}`);

  await find(declined);
  await page.getByRole("button", { name: `Decline ${declined}` }).click();
  await expect(list.getByText(declined)).toHaveCount(0);
  await decided.click();
  await expect(page.getByRole("list", { name: "Declined" })).toContainText(declined);

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Let Someone In" }).click();
  await page.getByLabel("Work Email").fill(direct);
  await page.getByRole("button", { name: "Approve And Email Them" }).click();
  // The panel closes and the page says what happened.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText(direct);
  await decided.click();
  await expect(page.getByRole("list", { name: "Approved" })).toContainText(direct);
});

test("someone who is not an admin cannot open the waitlist", async ({ page }) => {
  await signUp(page, `rep-${Date.now()}@agency.example`, `Rep Agency ${Date.now()}`);
  await page.getByRole("button", { name: "Your account" }).click();
  await expect(page.getByRole("menuitem", { name: "Beta Waitlist" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  const res = await page.goto(`${base()}/app/admin/beta`);
  expect(res?.status()).toBe(404);
});
