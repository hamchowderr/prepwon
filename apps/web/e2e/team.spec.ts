import { type Browser, expect, type Page, test } from "@playwright/test";
import { base, codeFor, inviteFor, signUp } from "./helpers";

async function invite(page: Page, email: string, role: "Member" | "Owner") {
  await page.goto(`${base()}/app/settings?tab=team`);
  const form = page.getByRole("form", { name: "Invite A Teammate" });
  await form.getByLabel("Teammate's Email").fill(email);
  await form.getByRole("radio", { name: role }).check();
  await form.getByRole("button", { name: "Send Invite" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Invite sent to ${email}.` })).toBeVisible();
  await expect(page.getByRole("list", { name: "Pending Invites" })).toContainText(email);
}

async function signInAs(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  const n = () => Math.floor(Math.random() * 254) + 1;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${n()}.${n()}.${n()}` });
  const link = /(https?:\/\/\S+\/sign-in\?email=\S+)/.exec((await inviteFor(email)).text)![1]!;
  await page.goto(`${base()}/sign-in${new URL(link).search}`);
  // The invite link carries the email, so the code is sent on arrival.
  await page.getByLabel("Sign-in code").fill(await codeFor(email));
  await page.waitForURL(`${base()}/app`);
  return page;
}

test("an invited teammate joins as a member, sees the company, and cannot change it", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const stamp = Date.now();
  const companyA = `Team Agency ${stamp}`;
  const companyB = `Second Agency ${stamp}`;
  const teammate = `sam-${stamp}@agency.example`;

  await signUp(page, `owner-${stamp}@agency.example`, companyA);
  await invite(page, teammate, "Member");
  expect((await inviteFor(teammate)).subject).toMatch(new RegExp(`invited you to ${companyA} on Prepwon$`));

  const other = await (await browser.newContext()).newPage();
  await signUp(other, `owner2-${stamp}@agency.example`, companyB);
  await invite(other, teammate, "Owner");

  const sam = await signInAs(browser, teammate);
  sam.on("pageerror", (e) => errors.push(e.message));
  // Two companies: the switcher opens either.
  const switcher = sam.getByRole("button", { name: "Switch company" });
  await expect(switcher).toContainText(companyA);
  await expect(switcher).toContainText("Member");

  await sam.goto(`${base()}/app/settings?tab=team`);
  await expect(sam.getByText("Only Owners Change The Team")).toBeVisible();
  await expect(sam.getByRole("form", { name: "Invite A Teammate" })).toHaveCount(0);
  await expect(sam.getByRole("button", { name: /^Remove/ })).toHaveCount(0);
  await expect(sam.getByRole("list", { name: "Team Members" })).toContainText(`owner-${stamp}@agency.example`);
  await expect(sam.getByRole("list", { name: "Team Members" })).toContainText(`${teammate} (You)`);

  // A member sees the company's tools without changing them, and connects their own calendar.
  await sam.goto(`${base()}/app/connections?open=hubspot`);
  await expect(sam.getByText("Only an owner of your company can connect or disconnect HubSpot.")).toBeVisible();
  await expect(sam.getByRole("button", { name: "Connect HubSpot" })).toBeDisabled();
  await sam.goto(`${base()}/app/connections?open=google_calendar`);
  await expect(sam.getByRole("button", { name: "Connect Google Calendar" })).toBeEnabled();
  await expect(sam.getByRole("list", { name: "Team Calendars" })).toHaveCount(0);
  // The owner sees who has connected a calendar.
  await page.goto(`${base()}/app/connections?open=google_calendar`);
  await expect(page.getByRole("list", { name: "Team Calendars" }).getByRole("listitem").filter({ hasText: teammate })).toContainText("Not Connected");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/connection-team.png` });

  await sam.getByRole("button", { name: "Switch company" }).click();
  await sam.getByRole("menuitem", { name: new RegExp(companyB) }).click();
  await expect(sam.getByRole("button", { name: "Switch company" })).toContainText(companyB);
  await expect(sam.getByRole("button", { name: "Switch company" })).toContainText("Owner");
  await sam.goto(`${base()}/app/settings?tab=team`);
  await expect(sam.getByRole("form", { name: "Invite A Teammate" })).toBeVisible();

  // The owner of the first company makes the teammate an owner, then removes them.
  await page.goto(`${base()}/app/settings?tab=team`);
  await expect(page.getByRole("list", { name: "Pending Invites" })).toHaveCount(0);
  await page.getByLabel(`Role for ${teammate}`).selectOption("owner");
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await page.getByRole("button", { name: `Remove ${teammate}` }).click();
  await expect(page.getByRole("list", { name: "Team Members" })).not.toContainText(teammate);

  // Phones: the team panel fits.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base()}/app/settings?tab=team`);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  // Long emails wrap inside their card instead of running past its edge.
  const spill = await page.evaluate(() =>
    [...document.querySelectorAll("main dd, main li span")].filter((el) => {
      const card = el.closest("section, [class*='rounded']");
      return card && el.getBoundingClientRect().right > card.getBoundingClientRect().right + 1;
    }).length,
  );
  expect(spill).toBe(0);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/settings-team-390.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("a long team shows five at a time and stays on Account And Team", async ({ page }) => {
  const stamp = Date.now();
  await signUp(page, `long-${stamp}@agency.example`, `Long Agency ${stamp}`);
  for (let i = 1; i <= 6; i++) await invite(page, `mate${i}-${stamp}@agency.example`, "Member");
  const waiting = page.getByRole("list", { name: "Pending Invites" }).getByRole("listitem");
  await expect(waiting).toHaveCount(5);
  await page.getByRole("navigation", { name: "Pending Invites Pages" }).getByRole("link", { name: "Next Page" }).click();
  await expect(waiting).toHaveCount(1);
  await expect(page.getByRole("tab", { name: "Account And Team" })).toHaveAttribute("aria-selected", "true");
  // Cancelling the only one there goes back to the page before it.
  await waiting.getByRole("button", { name: /^Cancel invite/ }).click();
  await expect(waiting).toHaveCount(5);
  await expect(page.getByRole("navigation", { name: "Pending Invites Pages" })).toHaveCount(0);
});
