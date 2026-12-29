import { LEVER_INFO, NUMBER_KEYS, NUMBER_QUESTIONS } from "@prepwon/domain";
import { expect, type Locator, test } from "@playwright/test";
import { base, seedBooking } from "./helpers";
import { agency, setReport } from "./space";

/** Every window the live call is tested at. */
const WINDOWS = [[1920, 1080], [1440, 900], [1440, 780], [1366, 768], [1360, 765], [1366, 650], [1280, 720], [1280, 600]] as const;

test("a practice call fits its window from start to end, with any number of questions", async ({ page }) => {
  test.setTimeout(120_000);
  const company = await agency(page, "Room Agency");
  await seedBooking(company);
  const problems = (n: number) => Array.from({ length: n }, (_, i) => ({ lever: "conv", problem: `Part ${i + 1} may be slow.`, quote: "Leave a message", source: "https://ridgeroofing.example/contact", ask: `When enquiry number ${i + 1} comes in while everyone is on a roof, what happens to it, and who calls them back?`, basis: "business" }));
  const numbers = NUMBER_KEYS.map((lever) => ({ lever, name: LEVER_INFO[lever as keyof typeof LEVER_INFO]?.name ?? lever, question: NUMBER_QUESTIONS[lever as keyof typeof NUMBER_QUESTIONS] })).filter((n) => n.question);
  const inView = (l: Locator, name: string) => expect(l, name).toBeInViewport({ ratio: 1 });
  const fits = async (at: string, buttons: Locator[]) => {
    for (const [width, height] of WINDOWS) {
      await page.setViewportSize({ width, height });
      const where = `${at} at ${width}x${height}`;
      await expect.poll(() => page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]), { message: `no scrolling ${where}` }).toEqual([0, 0]);
      await inView(page.getByRole("heading", { level: 1 }), `the owner ${where}`);
      await inView(page.getByRole("link", { name: /Back/ }), `the way back ${where}`);
      for (const b of buttons) await inView(b, `a button ${where}`);
      // Both cards start and end level, and every question that shows is whole.
      const cards = await page.locator("main > *").evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map((r) => `${Math.round(r.top)} ${Math.round(r.bottom)}`));
      expect(new Set(cards).size, `level cards ${where}: ${cards}`).toBe(1);
      const cut = await page.locator("main [role=listitem]").evaluateAll((all) =>
        all.filter((e) => e.getClientRects().length && e.getBoundingClientRect().bottom > e.closest("[role=list]")!.getBoundingClientRect().bottom + 1).map((e) => e.textContent),
      );
      expect(cut, `questions cut off ${where}`).toEqual([]);
      expect(await page.locator("main [role=listitem]:visible").count(), `questions in view ${where}`).toBeGreaterThan(1);
      const card = await page.locator("main > *").nth(1).evaluate((e) => {
        const last = [...e.querySelectorAll("[role=listitem]")].filter((q) => q.getClientRects().length).at(-1)!;
        return e.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom;
      });
      expect(card, `blank under the questions ${where}`).toBeLessThanOrEqual(24);
      if (process.env.SHOTS_DIR && [1440, 1280].includes(width)) await page.screenshot({ path: `${process.env.SHOTS_DIR}/room-${at.replace(/\W+/g, "-")}-${width}x${height}.png` });
    }
  };
  for (const [name, n] of [["with a full report", 8], ["with one problem", 1]] as const) {
    await setReport(company, { problems: problems(n), numbersToAsk: numbers });
    await page.goto(`${base()}/app/practice/bk1`);
    await fits(`before the call ${name}`, [page.getByRole("button", { name: "Start The Call" })]);
    await page.getByRole("button", { name: "Start The Call" }).click();
    await expect(page.getByText("About sixty, I think.")).toBeVisible();
    const end = page.getByRole("button", { name: "End Call" });
    await fits(`on the call ${name}`, [end, page.getByRole("group", { name: "Microphone" }), page.getByRole("timer"), page.getByRole("status"), page.getByText("About sixty, I think.")]);
    await end.click();
    await expect(page.getByRole("status")).toContainText("Call ended");
    await fits(`after the call ${name}`, [page.getByRole("link", { name: "See The Review" }), page.getByRole("button", { name: "Practice Again" })]);
  }
  // Those with no room are a press away.
  await setReport(company, { problems: problems(8), numbersToAsk: numbers });
  await page.reload();
  await page.getByRole("button", { name: "All 8 Questions" }).click();
  await expect(page.getByRole("dialog")).toContainText("When enquiry number 8 comes in");
});
