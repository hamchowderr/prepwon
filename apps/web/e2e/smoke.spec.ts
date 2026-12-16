import { expect, test, type Page } from "@playwright/test";

const ROUTES = [
  { path: "/", heading: /Turn booked calls into\s+signed\s+clients\./ },
  { path: "/product", heading: /One tool from booking to follow-up\./ },
  { path: "/who-its-for", heading: /For anyone whose next sale starts on a call\./ },
  { path: "/integrations", heading: /Works with the tools you already use\./ },
  { path: "/pricing", heading: /Pay for the calls you prepare\./ },
  { path: "/start", heading: /Start free/ },
];

const NAV = [
  { name: "Product", path: "/product" },
  { name: "Who It's For", path: "/who-its-for" },
  { name: "Integrations", path: "/integrations" },
  { name: "Pricing", path: "/pricing" },
];

const base = () => process.env.BASE_URL!;

/** Collects console errors and uncaught page errors while a test runs. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`${page.url()}: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`${page.url()}: ${err.message}`));
  return errors;
}

for (const route of ROUTES) {
  test(`${route.path} loads with no console errors`, async ({ page }) => {
    const errors = watchErrors(page);
    const response = await page.goto(base() + route.path);
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1").first()).toHaveText(route.heading);
    await expect(page.locator("header").first()).toBeVisible();
    await expect(page.locator("footer").first()).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForLoadState("load");
    expect(errors).toEqual([]);
  });
}

test("header nav links open each page", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(base() + "/");
  for (const link of NAV) {
    await page.locator("header nav").first().getByRole("link", { name: link.name, exact: true }).click();
    await expect(page).toHaveURL(base() + link.path);
    await expect(
      page.locator("header nav").first().getByRole("link", { name: link.name, exact: true }),
    ).toHaveAttribute("aria-current", "page");
  }
  await expect(page.locator("header").getByRole("link", { name: "Sign in" }).first()).toHaveAttribute(
    "href",
    "/sign-in",
  );
  expect(errors).toEqual([]);
});

test("/start sends the website and email to /sign-in", async ({ page }) => {
  await page.goto(base() + "/start");
  const form = page.locator("main form").first();
  await form.getByLabel(/website/i).fill("https://Acme.com/");
  await form.getByLabel(/email/i).fill("Rep@Acme.com");
  await form.getByRole("button", { name: "Email me a sign-in code" }).click();
  await page.waitForURL(/\/sign-in\?/);
  const url = new URL(page.url());
  expect(url.pathname).toBe("/sign-in");
  expect(url.searchParams.get("email")).toBe("rep@acme.com");
  expect(url.searchParams.get("website")).toBe("acme.com");
});

test("/start shows how to fix an invalid entry and stays put", async ({ page }) => {
  await page.goto(base() + "/start");
  const form = page.locator("main form").first();
  await form.getByLabel(/website/i).fill("acme");
  await form.getByLabel(/email/i).fill("rep");
  await form.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(form.getByText(/doesn't look like a website/)).toBeVisible();
  await expect(page).toHaveURL(base() + "/start");
});

test("the home industry picker switches the sample business", async ({ page }) => {
  await page.goto(base() + "/");
  const hero = page.locator(".x-dental").first();
  await expect(hero).toBeVisible();
  await page.locator("label.pk-hvac").first().click();
  await expect(page.locator("#ind-hvac")).toBeChecked();
  await expect(page.locator(".x-hvac").first()).toBeVisible();
  await expect(hero).toBeHidden();
});

test("the home hero asks only for the website and sends it to /sign-in", async ({ page }) => {
  await page.goto(base() + "/");
  const form = page.getByRole("form", { name: "Start free" }).first();
  await expect(form.getByLabel(/email/i)).toHaveCount(0);
  await form.getByLabel(/website/i).fill("https://Acme.com/");
  await form.getByRole("button", { name: /Start free/ }).click();
  await page.waitForURL(/\/sign-in\?/);
  const url = new URL(page.url());
  expect(url.searchParams.get("website")).toBe("acme.com");
  expect(url.searchParams.has("email")).toBe(false);
  await expect(page.getByLabel(/email/i)).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("story pictures move with the scroll", async ({ page }) => {
    await page.goto(base() + "/");
    const picture = page.locator(".story .inl").first();
    await picture.scrollIntoViewIfNeeded();
    await expect(picture).toBeVisible();
    const timeline = await picture.evaluate((el) => getComputedStyle(el).animationName);
    expect(timeline).toBe("pic");
    const rail = await page.locator(".story .rail").evaluate((el) => getComputedStyle(el).animationName);
    expect(rail).toBe("grow");
  });
});

/** Grids with a short last row ("3 then 1"), at a given width. */
async function unevenGrids(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("*")) {
      const style = getComputedStyle(el);
      const wrappingList = (el.tagName === "UL" || el.tagName === "OL") && style.display === "flex" && style.flexWrap === "wrap";
      if ((style.display !== "grid" && !wrappingList) || el.offsetParent === null) continue;
      const kids = [...el.children].filter(
        (k): k is HTMLElement => k instanceof HTMLElement && k.offsetParent !== null && k.offsetWidth > 0,
      );
      if (kids.length < 3) continue;
      const rows = new Map<number, DOMRect[]>();
      for (const k of kids) {
        const r = k.getBoundingClientRect();
        const top = Math.round(r.top);
        rows.set(top, [...(rows.get(top) ?? []), r]);
      }
      const ordered = [...rows.keys()].sort((a, b) => a - b).map((t) => rows.get(t)!);
      if (ordered.length < 2) continue;
      const first = ordered[0]!;
      const last = ordered[ordered.length - 1]!;
      const firstRight = Math.max(...first.map((r) => r.right));
      const lastRight = Math.max(...last.map((r) => r.right));
      const orphan = wrappingList ? last.length === 1 && first.length > 1 : firstRight - lastRight > 40;
      if (last.length < first.length && orphan) {
        out.push(`${ordered.map((r) => r.length).join("+")}: ${(el.innerText || "").replace(/\s+/g, " ").slice(0, 60)}`);
      }
    }
    return out;
  });
}

/** Small caps labels (`.ml`) that wrap onto a second line or spill out of their box. */
async function crampedLabels(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(".ml")) {
      if (el.offsetParent === null || el.offsetWidth === 0 || getComputedStyle(el).visibility !== "visible") continue;
      const lines = el.getClientRects().length > 1 || el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).fontSize) * 2.2;
      const box = el.parentElement!.getBoundingClientRect();
      const spill = el.getBoundingClientRect().right > box.right + 1;
      if (lines || spill) out.push((el.innerText || "").trim());
    }
    return out;
  });
}

test("each industry picker sits above the content it switches", async ({ page }) => {
  await page.goto(base() + "/");
  const below = await page.evaluate(() =>
    [...document.querySelectorAll("section")].flatMap((section) => {
      const picker = section.querySelector(".pk");
      const content = [...section.querySelectorAll<HTMLElement>(".x")].find((x) => x.offsetHeight > 0);
      if (!picker || !content) return [];
      return picker.getBoundingClientRect().top < content.getBoundingClientRect().top
        ? []
        : [(section.querySelector("h2")?.textContent ?? "").trim().slice(0, 40)];
    }),
  );
  expect(below).toEqual([]);
});

for (const width of [390, 768, 1280]) {
  test.describe(`grids at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });
    for (const route of ROUTES) {
      test(`${route.path} has no short last rows`, async ({ page }) => {
        await page.goto(base() + route.path);
        expect(await unevenGrids(page)).toEqual([]);
      });
      test(`${route.path} labels fit on one line`, async ({ page }) => {
        await page.goto(base() + route.path);
        expect(await crampedLabels(page)).toEqual([]);
      });
    }
  });
}

test.describe("phone menu", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("covers the screen, keeps the header in place and lines everything up", async ({ page }) => {
    await page.goto(base() + "/");
    const open = page.getByRole("button", { name: "Open menu" });
    const openBox = (await open.boundingBox())!;
    await open.click();
    const menu = page.getByRole("dialog");
    await expect(menu).toBeVisible();
    await menu.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    const box = (await menu.boundingBox())!;
    expect(box.x).toBe(0);
    expect(Math.round(box.width)).toBe(390);

    // The close button takes the menu button's place.
    const closeBox = (await menu.getByRole("button", { name: "Close menu" }).boundingBox())!;
    expect(Math.abs(closeBox.x - openBox.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(closeBox.y - openBox.y)).toBeLessThanOrEqual(2);

    // Every row and both buttons start on the same left edge.
    const nav = menu.getByRole("navigation", { name: "Mobile" });
    const lefts = await nav.evaluate((el) =>
      [...el.querySelectorAll("li, a.b, a.btn")].map((n) => Math.round(n.getBoundingClientRect().left)),
    );
    expect(new Set(lefts.slice(0, -1)).size).toBe(1);
    for (const item of NAV) await expect(nav.getByRole("link", { name: new RegExp(item.name) })).toBeVisible();

    // Sign in and Start free share one row of equal width.
    const signIn = (await nav.getByRole("link", { name: "Sign in" }).boundingBox())!;
    const start = (await nav.getByRole("link", { name: "Start free" }).boundingBox())!;
    expect(Math.round(signIn.y)).toBe(Math.round(start.y));
    expect(Math.abs(signIn.width - start.width)).toBeLessThanOrEqual(1);

    await menu.getByRole("button", { name: "Close menu" }).click();
    await expect(menu).toBeHidden();
  });
});

for (const width of [360, 390]) {
  test(`hero checks sit on one line at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(base() + "/");
    const row = page.getByRole("list", { name: "Free to start" });
    const boxes = await row.evaluate((ul) =>
      [...ul.children].map((li) => {
        const r = li.getBoundingClientRect();
        return { top: Math.round(r.top), right: r.right };
      }),
    );
    expect(new Set(boxes.map((b) => b.top)).size).toBe(1);
    expect(Math.max(...boxes.map((b) => b.right))).toBeLessThanOrEqual(width - 16);
  });
}
