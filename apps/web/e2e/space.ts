import { join } from "node:path";
import { openControlDb } from "@prepwon/db";
import { expect, type Page } from "@playwright/test";
import { signUp } from "./helpers";

/** How much of a card's width a blank area has to cover to count. */
export const ACROSS = 0.35;

/** Signs up a new agency and gives its name back. */
export async function agency(page: Page, name: string) {
  const company = `${name} ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  await signUp(page, `space-${Date.now()}-${Math.floor(Math.random() * 1e6)}@agency.example`, company);
  return company;
}

/** Puts these parts in bk1's report. */
export async function setReport(company: string, parts: Record<string, unknown>) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const db = await control.openOrgDb((await control.listOrgs()).find((o) => o.name === company)!.id);
    const now = JSON.parse(String((await db.execute("SELECT content FROM reports WHERE booking_id = 'bk1'")).rows[0]!.content));
    await db.execute({ sql: "UPDATE reports SET content = ? WHERE booking_id = 'bk1'", args: [JSON.stringify({ ...now, ...parts })] });
  } finally {
    control.close();
  }
}

/** The open side panel is a rounded card inside the window, and ends where what is in it does. */
export async function panelEnds(page: Page, at: string) {
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible();
  await panel.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const seen = await panel.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const body = [...el.children].find((c) => c.classList.contains("overflow-y-auto"))!;
    const last = Math.max(...[...body.querySelectorAll("*")].filter((e) => !e.closest(".sr-only")).map((e) => e.getBoundingClientRect().bottom));
    return {
      corners: [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomLeftRadius, style.borderBottomRightRadius].map(parseFloat),
      gaps: [box.top, box.left, innerWidth - box.right, innerHeight - box.bottom],
      blank: body.scrollHeight > body.clientHeight ? 0 : body.getBoundingClientRect().bottom - last,
    };
  });
  for (const c of seen.corners) expect(c, `a corner of the panel ${at}`).toBeGreaterThan(4);
  for (const g of seen.gaps) expect(g, `the page around the panel ${at}`).toBeGreaterThanOrEqual(8);
  expect(seen.blank, `blank at the panel's foot ${at}`).toBeLessThanOrEqual(24);
}
