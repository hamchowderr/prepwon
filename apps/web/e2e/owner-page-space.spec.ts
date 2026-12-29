import { expect, type Page, test } from "@playwright/test";
import { base } from "./helpers";
import { AUDIT_LIMITS, type AuditAmounts, amounts, auditPage, PLAN_LIMITS, type PlanAmounts, planPage } from "./owner-pages";

/** Blank taller than this, across `ACROSS` of the page's column, is a hole and not spacing. */
const TALLEST = 160;
const ACROSS = 0.35;

/** The tallest blank area in each band of the page, with the band's heading. Words, pictures, lines, controls and the edges of a card are not blank; the inside of a card is. */
const blanks = (page: Page) =>
  page.evaluate((across) => {
    const CELL = 8;
    return [...document.querySelectorAll<HTMLElement>("main .max-w-5xl")].map((column) => {
      const box = column.getBoundingClientRect();
      const [cols, rows] = [Math.floor(box.width / CELL), Math.ceil(box.height / CELL)];
      const inked = Array.from({ length: cols }, () => new Uint8Array(rows));
      const ink = (r: DOMRect) => {
        for (let x = Math.max(0, Math.floor((r.left - box.left) / CELL)); x < Math.min(cols, Math.ceil((r.right - box.left) / CELL)); x++)
          for (let y = Math.max(0, Math.floor((r.top - box.top) / CELL)); y < Math.min(rows, Math.ceil((r.bottom - box.top) / CELL)); y++) inked[x]![y] = 1;
      };
      const walk = document.createTreeWalker(column, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (n instanceof Text) {
          if (!n.data.trim() || n.parentElement!.closest(".sr-only")) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const r of range.getClientRects()) ink(r);
          continue;
        }
        const el = n as HTMLElement;
        const r = el.getBoundingClientRect();
        if (el.matches('svg, img, input, button, [role="img"], [aria-hidden="true"]')) ink(r);
        const style = getComputedStyle(el);
        // Where a card starts and ends shows as a line does.
        const edge = el !== column && !/, 0\)$|transparent/.test(style.backgroundColor);
        for (const [side, line] of [["Top", new DOMRect(r.x, r.y, r.width, 1)], ["Bottom", new DOMRect(r.x, r.bottom - 1, r.width, 1)], ["Left", new DOMRect(r.x, r.y, 1, r.height)], ["Right", new DOMRect(r.right - 1, r.y, 1, r.height)]] as const)
          if (edge || (parseFloat(style[`border${side}Width`]) > 0 && !/, 0\)$|transparent/.test(style[`border${side}Color`]))) ink(line);
      }
      // The longest run of rows with no ink in any column of a window that wide.
      const wide = Math.floor(cols * across);
      let tallest = 0;
      const runs = new Uint16Array(cols);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) runs[x] = inked[x]![y] ? 0 : runs[x]! + 1;
        for (let x = 0; x + wide <= cols; x++) tallest = Math.max(tallest, Math.min(...runs.subarray(x, x + wide)));
      }
      return { band: column.querySelector("h1, h2")?.textContent ?? "", height: tallest * CELL };
    });
  }, ACROSS);

const PAGES = [
  { name: "follow-up page", path: "follow-up", at: "f", cases: () => amounts<PlanAmounts>(PLAN_LIMITS, 40).map((a) => ({ a, body: planPage(a) as unknown })) },
  { name: "audit", path: "audit", at: "a", cases: () => amounts<AuditAmounts>(AUDIT_LIMITS, 40).map((a) => ({ a, body: auditPage(a) as unknown })) },
];
const PARTS = 4;

for (const { name, path, at, cases } of PAGES)
  for (let part = 0; part < PARTS; part++)
    test(`the ${name} has no blank areas, whatever is on it (${part + 1} of ${PARTS})`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.emulateMedia({ reducedMotion: "reduce" });
      const holes: string[] = [];
      for (const [i, { a, body }] of cases().entries()) {
        if (i % PARTS !== part) continue;
        const id = `space/${path}-${i}`;
        expect((await fetch(`${process.env.PREPWON_E2E_API}/__owner-page?path=/${path}/${id}`, { method: "POST", body: JSON.stringify(body) })).ok).toBe(true);
        const res = await page.goto(`${base()}/${at}/${id}?token=t`);
        expect(res?.status(), JSON.stringify(a)).toBe(200);
        for (const width of [768, 1024, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          const bands = await blanks(page);
          expect(bands.length, "bands on the page").toBeGreaterThan(1);
          for (const b of bands) if (b.height > TALLEST) holes.push(`${b.band}: ${b.height}px blank at ${width}px with ${JSON.stringify(a)}`);
        }
        await page.setViewportSize({ width: 390, height: 800 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `width on a phone with ${JSON.stringify(a)}`).toBeLessThanOrEqual(390);
      }
      expect(holes).toEqual([]);
    });
