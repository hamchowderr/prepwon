import { type Browser, expect, type Page, test } from "@playwright/test";
import { STUB_TRIAL } from "./api-stub";
import { base, seedPastCall, signUp, watch } from "./helpers";

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/plan-${name}.png`, fullPage: true });
};
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** A live page and its link, made by the rep. `off` are the parts the rep switches off first. */
async function livePage(page: Page, off: string[] = [], services: string[] = []): Promise<string> {
  const company = `Plan Agency ${Date.now()}`;
  await signUp(page, `plan-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("button", { name: "Write The Follow-Up Page" }).click();
  await page.getByRole("button", { name: "Change The Page" }).click();
  await page.getByLabel("Review Requests").check();
  for (const name of services) await page.getByLabel(name).check();
  await page.getByLabel("Pay Link").fill("https://pay.example.com/acme");
  if (off.length > 0) await page.getByRole("button", { name: "Change The Words And Parts" }).click();
  for (const name of off) await page.getByRole("switch", { name }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Approve And Open My Email" }).click();
  await expect(page.getByText("Not opened yet.")).toBeVisible();
  return (await page.getByRole("link", { name: "Open The Page" }).getAttribute("href"))!;
}

async function visit(browser: Browser, link: string, width: number, still = false): Promise<Page> {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: still ? "reduce" : "no-preference" });
  await page.goto(link);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  return page;
}

test("the prospect fills their empty room, picks the parts they want and accepts those", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const link = await livePage(page);
  const p = await visit(browser, link, 1440);
  const errors: string[] = [];
  watch(p, errors);

  // Six of twenty empty; two filled at $450 each is $3,900 a month.
  await expect(p.getByRole("img", { name: /room for 20 jobs, 4 of them empty/ })).toBeVisible();
  await expect(p.getByText("$3,900")).toBeVisible();
  await p.getByRole("slider").focus();
  await p.keyboard.press("ArrowRight");
  await expect(p.getByText("Fill 3 of the 6 empty jobs")).toBeVisible();
  await expect(p.getByText("$5,850")).toBeVisible();
  await expect(p.getByText("week 2", { exact: true })).toBeVisible();

  // Ten calls a day, half lost, one in four buys at $480: the sum is written out.
  await expect(p.getByText("$13,000", { exact: true })).toBeVisible();
  await expect(p.getByTestId("waiting-sum")).toHaveText(/10 enquiries a day.*50% never hear back.*25% would buy.*\$480 for each sale.*\$600 a day/);

  // What is paid once and what is paid every month are never one number.
  await expect(p.getByText("$2,400").first()).toBeVisible();
  await expect(p.getByText("$197/mo").first()).toBeVisible();
  await expect(p.getByText("$2,597")).toHaveCount(0);
  // Running costs are said under their service and are in neither total.
  await expect(p.getByText("Running costs: Texts, billed to you by the phone company. Up to $40 a month. Not part of this price.")).toHaveCount(1);
  await expect(p.getByTestId("plan-total")).toContainText("$197Every month");
  await expect(p.getByText("Running costs")).toHaveCount(1);

  await expect(p.getByText("You, telling us about one time it happened")).toBeVisible();

  // The people turn by themselves once, and stay where the prospect puts them.
  await p.getByRole("heading", { name: "What Changes For Each Person" }).scrollIntoViewIfNeeded();
  await p.getByRole("tab", { name: "Today" }).click();
  await shot(p, "1440");
  await p.waitForTimeout(2600);
  await expect(p.getByRole("tab", { name: "Today" })).toHaveAttribute("data-state", "active");
  await p.getByRole("tab", { name: "With This Plan" }).click();
  await expect(p.getByText("Needs a real call")).toBeVisible();

  // Each thing left out is shown as what it is.
  const leftOut = p.locator("section").filter({ has: p.getByRole("heading", { name: "What We Left Out" }) });
  await expect(leftOut.locator('[data-picture="ads"] + div')).toContainText("More Ads");
  await expect(leftOut.locator('[data-picture="phone"] + div')).toContainText("A New Phone System");
  if (process.env.SHOTS_DIR) await leftOut.screenshot({ path: `${process.env.SHOTS_DIR}/plan-left-out.png` });

  // Nothing says where a part came from.
  expect(await p.content()).not.toMatch(/Call \d\d:\d\d|call notes|puts owners/);

  // Fewer parts: a lower price, an earlier week, and none at all cannot be accepted.
  await p.getByRole("switch", { name: "Missed-Call Text Back" }).click();
  await expect(p.getByText("week 1", { exact: true })).toBeVisible();
  await p.getByRole("switch", { name: "Review Requests" }).click();
  await expect(p.getByRole("button", { name: "Accept The Plan" })).toBeDisabled();
  await p.getByRole("switch", { name: "Review Requests" }).click();
  await p.getByLabel("Your Name").fill("Dana Ortiz");
  await p.getByRole("button", { name: "Accept The Plan" }).click();
  await expect(p.getByRole("status").filter({ hasText: "Accepted by Dana Ortiz" })).toBeVisible();
  // The rep's own link asks for the whole plan, so it is gone.
  await p.reload();
  await expect(p.getByRole("link", { name: "Pay Now" })).toHaveCount(0);
  await expect(p.getByText("Missed-Call Text Back")).toHaveCount(0);
  await expect(p.getByRole("switch")).toHaveCount(0);
  expect(errors).toEqual([]);
  await p.context().close();
});

test("it fits a phone, reads with motion off, and shows one plain number without their room", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const link = await livePage(page);
  const phone = await visit(browser, link, 390);
  await shot(phone, "390");
  for (const width of [360, 390, 768, 1440]) {
    await phone.setViewportSize({ width, height: 900 });
    expect(await sideways(phone), `${width}px`).toBeLessThanOrEqual(0);
  }
  // A tap leaves no ring on what was tapped.
  await phone.getByRole("tab", { name: "With This Plan" }).click();
  expect(await phone.getByRole("tab", { name: "With This Plan" }).evaluate((e) => getComputedStyle(e).outlineStyle)).toBe("none");
  // The keyboard still shows where it is.
  await phone.keyboard.press("ArrowLeft");
  await expect(phone.getByRole("tab", { name: "Today" })).toHaveCSS("outline-style", "solid");
  await phone.context().close();

  const still = await visit(browser, link, 390, true);
  for (const name of ["What Is In The Way", "What Waiting Costs", "How You Compare", "Try It As Your Customer", "What Changes For Each Person", "What We Left Out", "Choose Where To Start", "What You May Be Wondering", "When You Say Yes"]) {
    const h = still.getByRole("heading", { name });
    await expect(h).toBeVisible();
    expect(await h.evaluate((e) => { let o = 1; for (let x: Element | null = e; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity); return o; })).toBe(1);
  }
  await expect(still.getByText("$3,900")).toBeVisible();
  await still.context().close();

  await page.getByRole("button", { name: "Change The Page" }).click();
  await page.getByRole("button", { name: "Change The Words And Parts" }).click();
  await page.getByRole("switch", { name: "Their Room For More Work" }).click();
  await page.getByRole("switch", { name: "What Waiting Costs" }).click();
  await page.getByRole("button", { name: "Update The Page" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const plain = await visit(browser, link, 1440);
  await expect(plain.getByRole("slider")).toHaveCount(0);
  await expect(plain.getByRole("heading", { name: "What Waiting Costs" })).toHaveCount(0);
  await expect(plain.getByText("50%").first()).toBeVisible();
  await expect(plain.getByText(/sit empty|a week/)).toHaveCount(0);
  await shot(plain, "plain-1440");

  // The total sits in the middle of the space beside the services, its words centred, also when their descriptions run long.
  const total = plain.getByTestId("plan-total");
  await expect(total).toHaveCSS("text-align", "center");
  const [card, list] = await total.evaluate((el) => {
    const services = el.previousElementSibling as HTMLElement;
    services.style.minHeight = "800px";
    return [el, services].map((x) => x.getBoundingClientRect()).map((r) => ({ height: r.height, middle: r.top + r.height / 2 }));
  });
  expect(card!.height).toBeLessThan(list!.height);
  expect(Math.abs(card!.middle - list!.middle)).toBeLessThan(2);
  await plain.context().close();
});

test("the prospect tries the texts and the booking as their own customer, and nothing leaves the page", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const link = await livePage(page, [], ["Online Booking"]);
  const p = await visit(browser, link, 1440);
  const calls: string[] = [];
  p.on("request", (r) => r.method() !== "GET" && calls.push(r.url()));
  const schedule = p.getByText("On Your Schedule").locator("..");
  await p.getByRole("heading", { name: "Try It As Your Customer" }).scrollIntoViewIfNeeded();
  await expect(schedule).toContainText("Empty until your customer picks a time");
  await shot(p, "try-text");

  await p.getByRole("button", { name: "Thursday at 2:00 PM" }).click();
  await expect(schedule).toContainText("Thursday at 2:00 PM");
  await expect(p.getByText("You are set. Reply here any time to change it.")).toBeVisible();
  await p.getByRole("button", { name: "Start Again" }).click();
  await expect(schedule).toContainText("Empty until");

  await p.getByRole("tab", { name: "Online Booking" }).click();
  await expect(p.getByText("Free roof inspection")).toBeVisible();
  await expect(p.getByRole("button", { name: "Pick A Time" })).toBeDisabled();
  await p.getByRole("button", { name: "Wednesday" }).click();
  await p.getByRole("button", { name: "1:00 PM" }).click();
  await shot(p, "try-booking");
  await p.getByRole("button", { name: "Book This Time" }).click();
  await expect(p.getByText("You Are Booked")).toBeVisible();
  await expect(schedule).toContainText("Wednesday at 1:00 PM");
  expect(calls).toEqual([]);

  await p.setViewportSize({ width: 360, height: 800 });
  expect(await sideways(p)).toBeLessThanOrEqual(0);
  await shot(p, "try-360");
  await p.context().close();

  // Without a service that has one, the section is gone.
  await page.getByRole("button", { name: "Change The Page" }).click();
  await page.getByLabel("Online Booking").uncheck();
  await page.getByLabel("Missed-Call Text Back").uncheck();
  await page.getByRole("button", { name: "Update The Page" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const without = await visit(browser, link, 1440);
  await expect(without.getByRole("heading", { name: "What Changes For Each Person" })).toBeVisible();
  await expect(without.getByRole("heading", { name: "Try It As Your Customer" })).toHaveCount(0);
  await without.context().close();
});

test("the Stripe link charges both prices, and the rep and the prospect see them apart", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const company = `Paid Agency ${Date.now()}`;
  await signUp(page, `paid-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await page.goto(`${base()}/app/connections?open=stripe`);
  await page.getByRole("button", { name: /Connect Stripe/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stripe is connected." })).toBeVisible();
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("button", { name: "Write The Follow-Up Page" }).click();
  await page.getByRole("button", { name: "Change The Page" }).click();
  await expect(page.getByText("for the one-time and monthly prices")).toBeVisible();
  await page.getByLabel("Review Requests").check();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Approve And Open My Email" }).click();
  await expect(page.getByText("Not opened yet.")).toBeVisible();
  await page.getByRole("button", { name: "Change The Page" }).click();
  const note = page.getByText(/^Stripe pay link for/);
  await expect(note).toContainText("$2,400 once and $197 a month");
  await expect(note).toContainText("The first month is due when they pay.");
  await note.scrollIntoViewIfNeeded();
  await shot(page, "pay-rep");
  await page.keyboard.press("Escape");
  const link = (await page.getByRole("link", { name: "Open The Page" }).getAttribute("href"))!;

  // They keep one part: the link and the words follow what they chose.
  const p = await visit(browser, link, 390);
  await p.getByRole("switch", { name: "Review Requests" }).click();
  await p.getByLabel("Your Name").fill("Dana Ortiz");
  await p.getByRole("button", { name: "Accept The Plan" }).click();
  for (const again of [false, true]) {
    if (again) await p.reload();
    await expect(p.getByText("You pay $1,500 once and $197 a month. The first month is due today.")).toBeVisible();
    await expect(p.getByRole("link", { name: "Pay Now" })).toHaveAttribute("href", "https://buy.stripe.example/1500-197");
  }
  await expect(p.getByText("$1,697")).toHaveCount(0);
  expect(await sideways(p)).toBeLessThanOrEqual(0);
  await shot(p, "pay-390");
  await p.context().close();
});

test("with two ways to start, the prospect picks one and pays only for that", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const company = `Two Ways Agency ${Date.now()}`;
  await signUp(page, `two-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await page.goto(`${base()}/app/connections?open=stripe`);
  await page.getByRole("button", { name: /Connect Stripe/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stripe is connected." })).toBeVisible();
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("button", { name: "Write The Follow-Up Page" }).click();
  await page.getByRole("button", { name: "Change The Page" }).click();
  await page.getByRole("button", { name: "Add A Second Way To Start" }).click();
  const second = page.getByRole("region", { name: "Second Way To Start" });
  await second.getByRole("checkbox", { name: "Missed-Call Text Back" }).check();
  await second.getByRole("checkbox", { name: "Review Requests" }).check();
  await second.scrollIntoViewIfNeeded();
  await shot(page, "two-ways-rep");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await page.getByRole("button", { name: "Approve And Open My Email" }).click();
  await expect(page.getByText("Not opened yet.")).toBeVisible();
  const link = (await page.getByRole("link", { name: "Open The Page" }).getAttribute("href"))!;

  for (const width of [1280, 360]) {
    const p = await visit(browser, link, width);
    const small = p.getByRole("region", { name: "Start Small" });
    const full = p.getByRole("region", { name: "Full Plan" });
    await expect(small).toContainText("$1,500Once$197Every month");
    await expect(full).toContainText("$2,400Once$197Every month");
    await expect(p.getByText("Pick one of the two ways to start above.")).toBeVisible();
    await p.getByLabel("Your Name").fill("Dana Ortiz");
    await expect(p.getByRole("button", { name: "Accept The Plan" })).toBeDisabled();
    expect(await sideways(p)).toBeLessThanOrEqual(0);
    await full.scrollIntoViewIfNeeded();
    await shot(p, `two-ways-${width}`);
    if (width === 360) {
      await full.getByRole("link", { name: "Start With This" }).click();
      await expect(full.getByRole("link", { name: "You Picked This" })).toHaveCount(1);
      await p.getByRole("button", { name: "Accept The Plan" }).click();
      await expect(p.getByRole("link", { name: "Pay Now" })).toHaveAttribute("href", "https://buy.stripe.example/2400-197");
      await p.reload();
      await expect(p.getByRole("region", { name: "Start Small" })).toHaveCount(0);
      await expect(p.getByText("Full Plan").first()).toBeVisible();
      await expect(p.getByRole("link", { name: "Pay Now" })).toHaveAttribute("href", "https://buy.stripe.example/2400-197");
    }
    await p.context().close();
  }
  await page.reload();
  await expect(page.getByLabel("After The Call").getByText("Full Plan")).toBeVisible();
});

test("the agency answers what clients keep once, and the page shows it word for word", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const company = `Keeps Agency ${Date.now()}`;
  await signUp(page, `keeps-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/settings?tab=page`);
  await page.getByRole("button", { name: "What The Client Keeps: 0 Of 4" }).click();
  await page.getByLabel("Whose Name Are The Accounts In?").fill("Yours, from day one.\nWe are guests in them.");
  await page.getByLabel("How Do You Cancel?").fill("Write to us. 30 days, no fee.");
  await page.getByLabel("Who Covers When We Are Away?").fill("Our partner agency answers within the hour.");
  await shot(page, "keeps-settings");
  await page.getByRole("button", { name: "Save The Answers" }).click();
  await expect(page.getByRole("button", { name: "What The Client Keeps: 3 Of 4" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(900);
  await shot(page, "keeps-tab");
  await page.setViewportSize({ width: 360, height: 780 });
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  await shot(page, "keeps-tab-360");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("button", { name: "Write The Follow-Up Page" }).click();
  await page.getByRole("button", { name: "Approve And Open My Email" }).click();
  await expect(page.getByText("Not opened yet.")).toBeVisible();
  const link = (await page.getByRole("link", { name: "Open The Page" }).getAttribute("href"))!;
  const p = await visit(browser, link, 1280);
  await expect(p.getByRole("heading", { name: "What You Keep" })).toBeVisible();
  // Each answer sits under the picture of its own question.
  await expect(p.locator('[data-picture="cover"] + div')).toContainText("Our partner agency answers within the hour.");
  await expect(p.locator('[data-picture="data"]')).toHaveCount(0);
  await expect(p.locator('[data-picture="accounts"] + div p')).toHaveText("Yours, from day one.\nWe are guests in them.", { useInnerText: true });
  await expect(p.getByText("How Do You Get Your Data Out?")).toHaveCount(0);
  await shot(p, "keeps-1280");
  await p.setViewportSize({ width: 360, height: 780 });
  expect(await sideways(p)).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: "Change The Page" }).click();
  await page.getByRole("button", { name: "Change The Words And Parts" }).click();
  await page.getByRole("switch", { name: "What The Client Keeps" }).click();
  await page.getByRole("button", { name: "Update The Page" }).click();
  await expect(page.getByRole("button", { name: "Update The Page" })).toHaveCount(0);
  await p.reload();
  await expect(p.getByRole("heading", { name: "What You Keep" })).toHaveCount(0);
  await p.context().close();
});

test("the published example is on the page only when the rep adds it, and the agency's own work takes its place", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const company = `Proof Agency ${Date.now()}`;
  await signUp(page, `proof-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("tab", { name: "Report" }).click();
  await page.getByRole("button", { name: /Proof To Mention/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Published by ServiceTitan. This is someone else’s work");
  await expect(page.getByRole("link", { name: "Read The Case Study" })).toHaveAttribute("href", /servicetitan\.com/);
  await shot(page, "proof-report");
  await page.keyboard.press("Escape");

  await page.getByRole("tab", { name: "After The Call" }).click();
  await page.getByRole("button", { name: "Write The Follow-Up Page" }).click();
  await page.getByRole("button", { name: "Approve And Open My Email" }).click();
  await expect(page.getByText("Not opened yet.")).toBeVisible();
  const link = (await page.getByRole("link", { name: "Open The Page" }).getAttribute("href"))!;
  const p = await visit(browser, link, 1280);
  const proof = p.getByRole("figure").filter({ hasText: "Read The Case Study" });
  await expect(p.getByRole("heading", { name: "What We Will Build" })).toBeVisible();
  await expect(proof).toHaveCount(0);

  await page.getByRole("button", { name: "Change The Page" }).click();
  await page.getByRole("button", { name: "Change The Words And Parts" }).click();
  const add = page.getByRole("switch", { name: "An Example From Their Industry" });
  await expect(add).not.toBeChecked();
  await add.click();
  await add.scrollIntoViewIfNeeded();
  await shot(page, "proof-rep");
  await page.getByRole("button", { name: "Update The Page" }).click();
  await expect(page.getByRole("button", { name: "Update The Page" })).toHaveCount(0);
  await p.reload();
  await expect(proof).toContainText("Summit Roofing");
  await expect(proof).toContainText("Published by ServiceTitan. This was not our work.");
  await shot(p, "proof-1280");

  await page.goto(`${base()}/app/settings?tab=page`);
  await page.getByRole("button", { name: "Past Work: None" }).click();
  await page.getByRole("combobox", { name: "Industry" }).click();
  await page.getByRole("option", { name: "Roofing" }).click();
  await page.getByLabel("Business", { exact: true }).fill("A roofer in Ohio");
  await page.getByLabel("What You Automated").fill("Missed calls get a text with a booking link.");
  await page.getByLabel("The Result").fill("12 more jobs in the first month");
  await page.getByRole("button", { name: "Add This Work" }).click();
  await expect(page.getByRole("list", { name: "Your Past Work" })).toContainText("12 more jobs in the first month");
  await shot(page, "proof-settings");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Past Work: 1" })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 780 });
  expect(await sideways(page)).toBeLessThanOrEqual(0);

  await p.setViewportSize({ width: 360, height: 780 });
  await p.reload();
  await expect(p.getByRole("figure").filter({ hasText: "Our own work." })).toContainText("12 more jobs in the first month");
  await expect(p.getByText("Summit Roofing")).toHaveCount(0);
  expect(await sideways(p)).toBeLessThanOrEqual(0);
  await p.context().close();
});

test("a trial shows its length and terms, charges its own price, and can be taken off the page", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const company = `Trial Agency ${Date.now()}`;
  await signUp(page, `trial-${Date.now()}@agency.example`, company);
  await seedPastCall(company, STUB_TRIAL);
  await page.goto(`${base()}/app/connections?open=stripe`);
  await page.getByRole("button", { name: /Connect Stripe/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stripe is connected." })).toBeVisible();
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("button", { name: "Write The Follow-Up Page" }).click();
  await page.getByRole("button", { name: "Change The Page" }).click();
  await page.getByRole("checkbox", { name: "Voice Agent" }).check();
  await page.getByRole("checkbox", { name: "Missed-Call Text Back" }).uncheck();
  const offer = page.getByRole("switch", { name: "Offer the trial of Voice Agent" });
  await expect(offer).toBeChecked();
  await shot(page, "trial-rep");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await page.getByRole("button", { name: "Approve And Open My Email" }).click();
  await expect(page.getByText("Not opened yet.")).toBeVisible();
  await expect(page.getByLabel("After The Call").getByText("$200 For 14 Days")).toBeVisible();
  const link = (await page.getByRole("link", { name: "Open The Page" }).getAttribute("href"))!;

  const p = await visit(browser, link, 390);
  await expect(p.getByText("$200 For 14 Days").first()).toBeVisible();
  for (const words of ["Trial: 14 days from when you accept", "It works when: It answers nine calls in ten", "Afterwards: Keep it at the full price, or we switch it off", "Full price: $3,000 + $600/mo"])
    await expect(p.getByText(words)).toBeVisible();
  await expect(p.getByTestId("plan-total")).toContainText("Total$200With the trial price of Voice Agent");
  expect(await sideways(p)).toBeLessThanOrEqual(0);
  await shot(p, "trial-390");

  // Sold in full instead, the page goes back to both prices.
  await page.getByRole("button", { name: "Change The Page" }).click();
  await offer.click();
  await page.getByRole("button", { name: "Update The Page" }).click();
  // The panel closes once the save is done; the prices beside it change before that.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByLabel("After The Call").getByText("$3,000 + $600/mo")).toBeVisible();
  await p.reload();
  await expect(p.getByText("It works when")).toHaveCount(0);
  await expect(p.getByTestId("plan-total")).toContainText("$3,000Once$600Every month");

  await page.getByRole("button", { name: "Change The Page" }).click();
  await offer.click();
  await page.getByRole("button", { name: "Update The Page" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByLabel("After The Call").getByText("$200 For 14 Days")).toBeVisible();
  await p.reload();
  await p.getByLabel("Your Name").fill("Dana Ortiz");
  await p.getByRole("button", { name: "Accept The Plan" }).click();
  await expect(p.getByRole("link", { name: "Pay Now" })).toHaveAttribute("href", "https://buy.stripe.example/200-0");
  await p.context().close();
});
