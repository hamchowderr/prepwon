import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openControlDb } from "@prepwon/db";
import { expect, type Page, test } from "@playwright/test";
import { base, signUp } from "./helpers";

const shots = process.env.SHOTS_DIR;

const CSV = `First Name,Last Name,E-mail 1 - Value,Phone 1 - Value
Priya,Shah,priya@shah.example,(555) 010-2001
Marcus,Reed,marcus@reed.example,
Priya,Shah,priya.work@shah.example,(555) 010-2001
Lena,Ortiz,,555-010-2003
Priya,Shah,PRIYA@shah.example,
`;

/** A picture for the pull request, once panels have finished sliding in. */
async function shot(page: Page, name: string) {
  if (!shots) return;
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${shots}/first-clients-${name}.png` });
}

const main = (page: Page) => page.locator("#main");
const people = (page: Page) => page.getByRole("list", { name: "Your People" });
const today = (page: Page) => page.getByRole("list", { name: "Write Today" });
const show = (page: Page, name: RegExp) => page.getByRole("navigation", { name: "Show" }).getByRole("link", { name }).click();
const sort = (page: Page, name: string, group: string) => people(page).getByRole("group", { name: `How close are you to ${name}?` }).getByRole("button", { name: group }).click();

async function messageOf(page: Page, name: RegExp): Promise<string> {
  await today(page).getByRole("button", { name }).click();
  const text = await page.getByRole("dialog").getByLabel("Message").inputValue();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  return text;
}

/** As if the message was written this many days ago. */
async function wroteDaysAgo(company: string, name: string, days: number) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const at = new Date(Date.now() - days * 86_400_000).toISOString();
    await (await control.openOrgDb(org.id)).execute({ sql: "UPDATE contacts SET written_at = ? WHERE name = ?", args: [at, name] });
  } finally {
    control.close();
  }
}

test("a contacts file becomes a list to write to, one message per group, and Prepwon sends nothing", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  const company = `Contacts Agency ${Date.now()}`;
  await signUp(page, `contacts-${Date.now()}@agency.example`, company);

  await page.getByRole("list", { name: "First Steps" }).getByRole("link", { name: /Find Your First Client/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Find Your First Client" })).toBeVisible();
  await shot(page, "empty");

  // A file with nobody in it says so.
  const file = page.getByLabel("Contacts File", { exact: true });
  await file.setInputFiles({ name: "notes.csv", mimeType: "text/csv", buffer: Buffer.from("a,b\n1,2\n") });
  await expect(main(page).getByRole("alert")).toHaveText("No contacts found in that file. Use a .csv or .vcf contacts file.");

  // Priya is in the file three times and on the list once.
  await file.setInputFiles({ name: "contacts.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) });
  await expect(people(page).getByRole("listitem")).toHaveCount(3);
  await file.setInputFiles({ name: "contacts.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) });
  await expect(main(page).getByRole("status")).toHaveText("0 added, 3 already on your list.");
  await expect(people(page).getByRole("listitem")).toHaveCount(3);

  // One typed in, with how close they are.
  await page.getByRole("button", { name: "Add A Person" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Omar Haddad");
  await page.getByLabel("Email", { exact: true }).fill("omar@haddad.example");
  await page.getByRole("radio", { name: /Close/ }).check();
  await shot(page, "add");
  await page.getByRole("button", { name: "Add Person" }).click();
  await expect(today(page).getByRole("button", { name: /Omar Haddad/ })).toBeVisible();

  await sort(page, "Priya Shah", "Know Well");
  await expect(today(page).getByRole("button", { name: /Priya Shah/ })).toBeVisible();
  await sort(page, "Marcus Reed", "Been A While");
  await expect(today(page).getByRole("listitem")).toHaveCount(3);

  // What the builder says about their work is in every draft.
  await page.getByRole("button", { name: /About Your Work/ }).click();
  await page.getByLabel("What You're Working On").fill("a phone line that books jobs after hours");
  await page.getByLabel("Who You Help").fill("plumbing companies");
  await shot(page, "about");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Each group has its own message, with the person's first name in it.
  const messages = [await messageOf(page, /Omar/), await messageOf(page, /Priya/), await messageOf(page, /Marcus/)];
  expect(new Set(messages.map((m) => m.replace(/Omar|Priya|Marcus/, ""))).size).toBe(3);
  for (const [i, name] of ["Omar", "Priya", "Marcus"].entries()) {
    expect(messages[i]).toContain(`Hi ${name},`);
    expect(messages[i]).toContain("a phone line that books jobs after hours");
  }

  // Their own words for one group replace Prepwon's.
  await page.getByRole("list", { name: "Your Messages" }).getByRole("button", { name: /^Know Well/ }).click();
  await page.getByRole("textbox", { name: "Know Well Message" }).fill("Hey [First Name], who should I talk to?");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await messageOf(page, /Priya/)).toBe("Hey Priya, who should I talk to?");

  // They send it from their own email or texts, then mark it.
  await today(page).getByRole("button", { name: /Priya/ }).click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("link", { name: "Open In Email" })).toHaveAttribute("href", /^mailto:priya%40shah\.example\?.*Hey%20Priya/);
  await expect(panel.getByRole("link", { name: "Open In Texts" })).toHaveAttribute("href", /^sms:5550102001\?&body=Hey%20Priya/);
  await shot(page, "person");
  await panel.getByRole("button", { name: "I Wrote To Priya" }).click();
  await expect(main(page).getByText("1 of 10 written")).toBeVisible();
  await expect(today(page).getByRole("button", { name: /Priya/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await today(page).getByRole("button", { name: /Omar/ }).click();
  await page.getByRole("button", { name: "I Wrote To Omar" }).click();
  await expect(main(page).getByText("2 of 10 written")).toBeVisible();

  // Ten days on, both are due a follow-up; the one who replied gets none.
  await wroteDaysAgo(company, "Priya Shah", 11);
  await wroteDaysAgo(company, "Omar Haddad", 11);
  await page.goto(`${base()}/app/first-clients?show=waiting`);
  await expect(today(page).getByText("Follow-Up", { exact: true })).toHaveCount(2);
  await people(page).getByRole("button", { name: /Priya/ }).click();
  await page.getByRole("button", { name: "They Replied" }).click();
  await expect(today(page).getByRole("button", { name: /Priya/ })).toHaveCount(0);
  await page.goto(`${base()}/app/first-clients?show=replied`);
  await people(page).getByRole("button", { name: /Priya/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Thank them.");
  await expect(page.getByRole("dialog").getByLabel("Message")).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Omar gets his one follow-up, and then nothing more.
  await today(page).getByRole("button", { name: /Omar/ }).click();
  await page.getByRole("button", { name: "I Wrote To Omar" }).click();
  await expect(main(page).getByText("1 of 10 written")).toBeVisible();
  await page.goto(`${base()}/app/first-clients`);
  await expect(today(page).getByRole("button", { name: /Omar/ })).toHaveCount(0);

  await show(page, /^To Write/);
  await expect(people(page).getByRole("button", { name: /Marcus/ })).toBeVisible();
  await page.getByLabel("Find Someone").fill("lena");
  await page.getByRole("button", { name: "Find", exact: true }).click();
  await expect(people(page).getByRole("listitem")).toHaveCount(1);

  // Nothing went out: the app's own mail holds only this person's sign-in code.
  expect(readFileSync(process.env.PREPWON_TEST_MAILBOX!, "utf8")).not.toMatch(/shah\.example|haddad\.example|reed\.example/);
  expect(errors).toEqual([]);
});
