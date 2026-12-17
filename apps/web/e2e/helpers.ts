import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

export const base = () => process.env.BASE_URL!;

async function codeFor(email: string): Promise<string> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    let text = "";
    try {
      text = readFileSync(process.env.PREPWON_TEST_MAILBOX!, "utf8");
    } catch {}
    const code = text.split("\n").filter(Boolean).map((l) => JSON.parse(l) as { email: string; code: string }).filter((m) => m.email === email).at(-1)?.code;
    if (code) return code;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No sign-in code for ${email}`);
}

export async function signUp(page: Page, email: string, company: string) {
  const n = () => Math.floor(Math.random() * 254) + 1;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${n()}.${n()}.${n()}` });
  await page.goto(`${base()}/sign-in?website=agency.example`);
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await page.getByLabel("Sign-in code").fill(await codeFor(email));
  await page.waitForURL(/\/app\/setup/);
  await page.getByLabel("Company name").fill(company);
  await page.getByRole("button", { name: "Continue to Prepwon" }).click();
  await page.waitForURL(`${base()}/app`);
}
