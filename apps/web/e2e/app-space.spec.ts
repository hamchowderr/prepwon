import { likelyPushbacks, worksheet } from "@prepwon/domain";
import { expect, test } from "@playwright/test";
import { BETTER } from "./api-stub";
import { blanks } from "./blanks";
import { base, seedBooking } from "./helpers";
import { ACROSS, agency, panelEnds, setReport } from "./space";

/** Blank taller than this across a third of a card is a hole and not spacing. */
const TALLEST = 96;

const NAMES = ["Missed-Call Text Back", "Online Booking", "Quote Follow-Up", "Speed To Lead", "Voice Agent", "Review Requests", "Rebooking Reminders", "Admin Automation", "Past-Customer Reactivation"];
const services = (n: number) => NAMES.slice(0, n).map((name, i) => ({ id: `sv${i}`, name, lever: "conv", price: 1500 + i * 400, monthly: i % 2 ? 250 : null }));

/** What fills the report's other parts, so its height is that of a full one. */
const FULL = {
  talk: { words: [{ word: "Square", means: "100 square feet of roof" }], putsOff: ["Long emails"] },
  pushbacks: likelyPushbacks([{ field: "tools_used", label: "Tools", value: ["Jobber"], source: null, quote: null }], ["Long emails"]),
  problems: Array.from({ length: 6 }, (_, i) => ({ lever: "conv", problem: `Part ${i + 1} may be slow.`, quote: "Leave a message", source: "https://ridgeroofing.example/contact", ask: `When enquiry number ${i + 1} comes in while everyone is on a roof, what happens next?`, basis: "business" })),
};

test("Where To Look First has no blank areas with any number of services, and the report fits a laptop", async ({ page }) => {
  test.setTimeout(120_000);
  const company = await agency(page, "Band Agency");
  await seedBooking(company);
  const band = page.getByRole("region", { name: "Where To Look First" });
  const holes: string[] = [];
  for (const sheet of [worksheet({ playbookId: "hvac", kind: "install", facts: [] }), undefined])
    for (let n = 0; n <= 9; n++) {
      await setReport(company, { worksheet: sheet, ...FULL, fixes: services(n), better: n % 2 ? BETTER : undefined });
      await page.goto(`${base()}/app/report/bk1`);
      await expect(band).toBeVisible();
      for (const width of [1440, 1100, 768, 390]) {
        await page.setViewportSize({ width, height: 900 });
        const at = `${n} services${sheet ? " and the numbers" : ""} at ${width}px`;
        const [found] = await blanks(page, "section[aria-labelledby=focus-title]", ACROSS);
        if (found!.height > TALLEST) holes.push(`${found!.height}px blank with ${at}`);
        // Tiles of one row are one size, and the last row is full where there is room for more than two in one.
        const rows = await band.getByRole("listitem").evaluateAll((all) => {
          const by = new Map<number, DOMRect[]>();
          for (const r of all.map((li) => li.getBoundingClientRect())) by.set(Math.round(r.y), [...(by.get(Math.round(r.y)) ?? []), r]);
          return [...by.values()].map((row) => ({ count: row.length, sizes: new Set(row.map((r) => `${Math.round(r.width)}x${Math.round(r.height)}`)).size }));
        });
        for (const row of rows) expect(row.sizes, `sizes in a row with ${at}`).toBe(1);
        if (width === 1440 && rows.length) expect(rows.at(-1)!.count, `the last row with ${at}`).toBe(rows[0]!.count);
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `width with ${at}`).toBeLessThanOrEqual(width);
        if (width === 1440) expect(await page.evaluate(() => document.documentElement.scrollHeight), `the report's height with ${at}`).toBeLessThanOrEqual(900);
        if (process.env.SHOTS_DIR && width === 1440) await page.screenshot({ path: `${process.env.SHOTS_DIR}/full-${sheet ? "numbers" : "plain"}-${n}.png` });
        if (process.env.SHOTS_DIR) await band.screenshot({ path: `${process.env.SHOTS_DIR}/band-${sheet ? "numbers" : "plain"}-${n}-${width}.png` });
      }
      if (n > 6) {
        await page.setViewportSize({ width: 1440, height: 900 });
        await band.getByRole("button", { name: `All ${n} Services` }).click();
        for (const name of NAMES.slice(0, n)) await expect(page.getByRole("dialog")).toContainText(name);
        await page.keyboard.press("Escape");
      }
    }
  expect(holes).toEqual([]);
});

test("a side panel is a rounded card that ends where its text does", async ({ page }) => {
  test.setTimeout(90_000);
  const company = await agency(page, "Panel Agency");
  await seedBooking(company);
  await setReport(company, { ...FULL, better: BETTER });
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`${base()}/app/report/bk1`);
    for (const name of [/^Likely Pushback/, /^How They Talk/, /^The Business/, /^Confirmation Call/, /See The Example To Show/]) {
      await page.getByRole("button", { name }).click();
      await panelEnds(page, `${name} at ${width}px`);
      if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/panel-${String(name).replace(/\W+/g, "-")}-${width}.png` });
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
  }
  // One with more than the window holds scrolls inside, and keeps its own edges in view.
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.getByRole("button", { name: /^Likely Pushback/ }).click();
  await panelEnds(page, "in a short window");
});
