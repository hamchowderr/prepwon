import { expect, test } from "@playwright/test";
import { blanks } from "./blanks";
import { base, cardAction, seedCallNotes, seedPastCall } from "./helpers";
import { ACROSS, agency, panelEnds } from "./space";

/** Blank taller than this across a third of a card is a hole. A card with a button at its foot also has the room beside that button. */
const BESIDE_BUTTONS = 140;

test("After The Call's cards have two buttons at most, and no blank areas", async ({ page }) => {
  test.setTimeout(120_000);
  const company = await agency(page, "Cards Agency");
  await seedPastCall(company);
  await seedCallNotes(company);
  const cards = page.locator("#main section:has(> * h2), #main section:has(> h2)").filter({ visible: true });
  const look = async (at: string) => {
    for (const width of [1440, 1280, 1100, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const card of await cards.all()) {
        const title = await card.getByRole("heading", { level: 2 }).first().innerText();
        const buttons = card.locator("[data-slot=card-actions]").locator("button:visible, a:visible");
        expect(await buttons.count(), `buttons at the foot of ${title}, ${at}`).toBeLessThanOrEqual(2);
        const tops = await buttons.evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().y)));
        expect(new Set(tops).size, `rows of buttons in ${title} at ${width}px, ${at}`).toBeLessThanOrEqual(1);
      }
      if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/after-${at.replace(/\W+/g, "-")}-${width}.png`, fullPage: true });
      const holes = (await blanks(page, "#main section:has(> * h2), #main section:has(> h2)", ACROSS)).filter((b) => b.height > BESIDE_BUTTONS);
      expect(holes, `blank areas at ${width}px, ${at}`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `width ${at}`).toBeLessThanOrEqual(width);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  };
  await page.goto(`${base()}/app/report/bk1`);
  await expect(page.getByRole("button", { name: "Record The Outcome" })).toBeVisible();
  await look("before anything is written");

  await page.getByRole("button", { name: "Write The Follow-Up Page" }).click();
  await expect(page.getByRole("button", { name: "Approve And Email" })).toBeVisible();
  await page.getByRole("button", { name: "Make The Audit" }).click();
  await expect(page.getByRole("button", { name: "Share The Audit" })).toBeVisible();
  await look("with drafts");

  // Won, with a line of results: the card's two buttons are the outcome and the results.
  await page.getByRole("button", { name: "Record The Outcome" }).click();
  const form = page.getByRole("form", { name: "Call Outcome" });
  await form.getByText("Won", { exact: true }).click();
  await form.getByLabel("What Closed It").fill("They saw the missed calls.");
  await form.getByRole("button", { name: "Save Outcome" }).click();
  await expect(page.getByRole("button", { name: "Add Results" })).toBeVisible();
  await page.getByRole("button", { name: "Share The Audit" }).click();
  await expect(page.getByRole("link", { name: "Open The Audit" })).toBeVisible();
  await look("won");

  // Everything taken off the page's foot is still a press away.
  await cardAction(page, "The Follow-Up Page", "Read The Email");
  await expect(page.getByRole("dialog", { name: "Follow-Up Email" })).toBeVisible();
  await panelEnds(page, "with a footer");
  await page.keyboard.press("Escape");
  await cardAction(page, "The Audit", "Change The Audit");
  await expect(page.getByRole("dialog", { name: "Change The Audit" })).toBeVisible();
});
