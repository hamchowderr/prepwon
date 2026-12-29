import { expect, test } from "@playwright/test";
import { blanks } from "./blanks";
import { base } from "./helpers";
import { AUDIT_LIMITS, type AuditAmounts, amounts, auditPage, PLAN_LIMITS, type PlanAmounts, planPage } from "./owner-pages";

/** Blank taller than this, across `ACROSS` of the page's column, is a hole and not spacing. */
const TALLEST = 160;
const ACROSS = 0.35;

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
          const bands = await blanks(page, "main .max-w-5xl", ACROSS);
          expect(bands.length, "bands on the page").toBeGreaterThan(1);
          for (const b of bands) if (b.height > TALLEST) holes.push(`${b.band}: ${b.height}px blank at ${width}px with ${JSON.stringify(a)}`);
        }
        await page.setViewportSize({ width: 390, height: 800 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `width on a phone with ${JSON.stringify(a)}`).toBeLessThanOrEqual(390);
      }
      expect(holes).toEqual([]);
    });
