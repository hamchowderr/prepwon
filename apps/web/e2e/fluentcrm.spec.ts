import { expect, test } from "@playwright/test";
import { base, signUp } from "./helpers";

test("an owner connects their own FluentCRM, reconnects when its access ends, and disconnects", async ({ page }) => {
  test.setTimeout(90_000);
  const stamp = Date.now();
  const passwords = async (method = "GET", password = "") => ((await (await fetch(`${process.env.PREPWON_E2E_API}/__site-passwords?password=${password}`, { method })).json()) as { kinds: string[] }).kinds;
  const shot = async (name: string) => {
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/fluentcrm-${name}.png` });
  };
  // WordPress's approval page, on the company's own site: approving returns with a password in the address.
  const given: string[] = [];
  await page.route("https://crm.agency.example/wp-admin/authorize-application.php*", async (route) => {
    const back = new URL(new URL(route.request().url()).searchParams.get("success_url")!);
    const no = new URL(back);
    no.searchParams.set("success", "false");
    const password = `first-${stamp}-${given.length}`;
    given.push(password);
    await passwords("POST", password);
    for (const [k, v] of Object.entries({ site_url: "https://crm.agency.example", user_login: "owner", password })) back.searchParams.set(k, v);
    const link = (url: URL, text: string) => `<a href="${url.href.replaceAll("&", "&amp;")}">${text}</a>`;
    await route.fulfill({ contentType: "text/html", body: link(back, "Yes, I approve") + link(no, "No, I do not approve") });
  });

  await signUp(page, `fluent-${stamp}@agency.example`, `Fluent Agency ${stamp}`);
  await page.goto(`${base()}/app/connections`);
  await page.getByRole("region", { name: "CRM" }).getByRole("link", { name: /^FluentCRM/ }).click();
  const panel = page.getByRole("region", { name: "FluentCRM" });
  const address = panel.getByLabel("Site Address");
  const connect = panel.getByRole("button", { name: "Connect FluentCRM" });
  await expect(address).toBeVisible();
  // The card is as wide as what is in it, not the page.
  expect((await panel.boundingBox())!.width).toBeLessThan(700);
  await shot("start");

  // A WordPress site without FluentCRM says so, and what was typed stays.
  await address.fill("www.agency.example");
  await connect.click();
  await expect(panel.getByRole("alert")).toContainText("FluentCRM isn't active on it");
  await expect(address).toHaveValue("www.agency.example");

  // Refusing on the site connects nothing.
  await address.fill("crm.agency.example/wp-admin/");
  await connect.click();
  await page.getByRole("link", { name: "No, I do not approve" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "wasn't approved" })).toBeVisible();
  await expect(panel.getByText("Not Connected")).toBeVisible();
  await passwords("DELETE");

  // Approving connects it, and no password stays in the address or on the page.
  await address.fill("crm.agency.example");
  await connect.click();
  await page.getByRole("link", { name: "Yes, I approve" }).click();
  await expect(page.getByRole("status").filter({ hasText: "FluentCRM is connected." })).toBeVisible();
  await expect(page).toHaveURL(`${base()}/app/connections?back=fluentcrm`);
  await expect(panel.getByText("Site: crm.agency.example")).toBeVisible();
  const html = await page.content();
  for (const secret of [...given, "kept-"]) expect(html).not.toContain(secret);
  await shot("connected");
  expect(await passwords(), "the password from the address is gone from the site").toEqual(["kept"]);

  // The site dropped its access: the page says so and reconnects to the same site.
  await passwords("DELETE");
  await page.goto(`${base()}/app/connections?open=fluentcrm`);
  await expect(panel.getByText("Needs Attention")).toBeVisible();
  await expect(panel.getByText("The sign-in stopped working.")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await shot("expired-390");
  await panel.getByRole("button", { name: "Reconnect" }).click();
  await page.getByRole("link", { name: "Yes, I approve" }).click();
  await expect(panel.getByText("Connected", { exact: true })).toBeVisible();

  await panel.getByRole("button", { name: "Disconnect" }).click();
  await expect(panel.getByText("Not Connected")).toBeVisible();
  await expect(address).toBeVisible();
  expect(await passwords(), "disconnecting removes Prepwon's password from the site").toEqual([]);
  // An address someone else made, or an old one, is not taken.
  await page.goto(`${base()}/app/connections/fluentcrm?state=x&site_url=https://crm.agency.example&user_login=owner&password=first`);
  await expect(page.getByRole("alert").filter({ hasText: "already used" })).toBeVisible();
  await expect(panel.getByText("Not Connected")).toBeVisible();
});
