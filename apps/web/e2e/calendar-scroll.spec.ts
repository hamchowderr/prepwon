import { expect, type Page, test } from "@playwright/test";
import { base, signUp } from "./helpers";

/** The Calendar page with a connected calendar, on the week. */
async function openCalendar(page: Page, name: string) {
  const stamp = Date.now();
  await signUp(page, `${name}-${stamp}@agency.example`, `${name} ${stamp}`);
  await page.goto(`${base()}/app/calendar`);
  await page.getByRole("button", { name: "Connect Google Calendar" }).click();
  await expect(page).toHaveURL(/\/app\/calendar\?calendar=connected$/);
  const cal = page.getByRole("region", { name: "Meetings" });
  await expect(cal.getByRole("button", { name: "Week", exact: true })).toBeVisible();
  return cal;
}

/** Wheel events over the grid, `gap` ms apart. */
async function wheel(page: Page, { x = 0, y = 0, times, gap }: { x?: number; y?: number; times: number; gap: number }) {
  const box = (await page.getByRole("region", { name: "Meetings" }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 300);
  for (let i = 0; i < times; i++) {
    await page.mouse.wheel(x, y);
    await page.waitForTimeout(gap);
  }
}

/** The first day on screen: buffer days beside it are inert. */
const firstDay = (page: Page) =>
  page.getByRole("region", { name: "Meetings" }).locator('[role="group"][aria-label]:not([inert])').first();

const named = (d: Date) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

test("scrolling the week with short pauses keeps every day scrolled", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCalendar(page, "scroll-week");
  const start = (await firstDay(page).getAttribute("aria-label"))!;
  const from = new Date(`${start}, ${new Date().getFullYear()}`);
  const width = (await firstDay(page).boundingBox())!.width;

  // One day per turn of the wheel, each while the last one is still settling.
  await wheel(page, { x: Math.round(width), times: 5, gap: 220 });
  from.setDate(from.getDate() + 5);
  await expect(firstDay(page)).toHaveAttribute("aria-label", named(from));
});

test("the month scrolls a week per turn of the wheel, with none lost", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const cal = await openCalendar(page, "scroll-month");
  await cal.getByRole("button", { name: "Week", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Month/ }).click();
  const first = () => cal.locator("div.grid.min-h-0:not([inert]) [data-date]").first();
  await expect(first()).toBeVisible();
  const from = new Date(`${(await first().getAttribute("data-date"))!.slice(0, 10)}T00:00:00`);
  const height = (await first().boundingBox())!.height;

  await wheel(page, { y: Math.round(height), times: 4, gap: 220 });
  from.setDate(from.getDate() + 28);
  const pad = (n: number) => String(n).padStart(2, "0");
  await expect(first()).toHaveAttribute("data-date", new RegExp(`^${from.getFullYear()}-${pad(from.getMonth() + 1)}-${pad(from.getDate())}`));
});

test("a burst of wheel events is drawn once per frame", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCalendar(page, "scroll-burst");
  // Eight events in one frame, as a trackpad sends them, for ten frames.
  const drawn = await page.evaluate(async () => {
    const day = document.querySelector('section[aria-label="Meetings"] [role="group"]:not([inert])')!;
    const moved = day.closest<HTMLElement>('[style*="translateX"]')!;
    let changes = 0;
    const seen = new MutationObserver((m) => (changes += m.length));
    seen.observe(moved, { attributes: true, attributeFilter: ["style"] });
    for (let frame = 0; frame < 10; frame++) {
      for (let i = 0; i < 8; i++) {
        day.dispatchEvent(new WheelEvent("wheel", { deltaX: 2, bubbles: true, cancelable: true }));
        await new Promise((r) => {
          const c = new MessageChannel();
          c.port1.onmessage = r;
          c.port2.postMessage(0);
        });
      }
      await new Promise(requestAnimationFrame);
    }
    seen.disconnect();
    return changes;
  });
  expect(drawn).toBeGreaterThan(0);
  // One frame can start mid-burst on a slow machine; 80 events must not mean 80 draws.
  expect(drawn).toBeLessThanOrEqual(30);
});

test("a long scroll draws no more days than a short one, and the title follows it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const cal = await openCalendar(page, "scroll-long");
  await cal.getByRole("button", { name: "Week", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Month/ }).click();
  const cells = cal.locator("[data-date]");
  await expect(cells.first()).toBeAttached();
  const before = await cells.count();
  const title = await cal.getByRole("heading", { level: 2 }).textContent();
  const during = await page.evaluate(async () => {
    const box = document.querySelector('section[aria-label="Meetings"]')!.getBoundingClientRect();
    for (let i = 0; i < 30; i++) {
      const over = document.elementFromPoint(box.left + box.width / 2, box.top + 300)!;
      over.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, bubbles: true, cancelable: true }));
      await new Promise(requestAnimationFrame);
    }
    // Still mid-scroll: the calendar settles 150 ms after the last event.
    return {
      cells: document.querySelectorAll('section[aria-label="Meetings"] [data-date]').length,
      title: document.querySelector('section[aria-label="Meetings"] h2')!.textContent,
    };
  });
  expect(during.cells).toBe(before);
  expect(during.title).not.toBe(title);
});
