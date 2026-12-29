import { expect, test, type Page } from "@playwright/test";

/** The app's one public page; the website has its own repo and tests. */
const ROUTES = [{ path: "/sign-in", heading: /Sign in/i }];

const NAV = [
  { name: "Product" },
  { name: "Who It's For" },
  { name: "Integrations" },
];

const SITE = "https://prepwon.com";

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

for (const width of [390, 768, 1280]) {
  test.describe(`grids at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });
    for (const route of ROUTES) {
      test(`${route.path} has no short last rows`, async ({ page }) => {
        await page.goto(base() + route.path);
        expect(await unevenGrids(page)).toEqual([]);
      });
    }
  });
}

test.describe("phone menu", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("covers the screen, keeps the header in place and lines everything up", async ({ page }) => {
    await page.goto(base() + "/sign-in");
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

test("every link on every page leads somewhere", async ({ page, request }) => {
  const broken: string[] = [];
  const seen = new Set<string>();
  for (const route of ROUTES) {
    await page.goto(base() + route.path);
    const links = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLAnchorElement>("a[href]")].map((a) => a.getAttribute("href")!),
    );
    for (const href of links) {
      if (href.startsWith("#")) {
        const id = href.slice(1);
        if (!id || !(await page.locator(`[id="${id}"]`).count())) broken.push(`${route.path} → ${href}`);
        continue;
      }
      if (/^(https?:|mailto:)/.test(href)) continue;
      const [path, hash] = href.split("#");
      if (!seen.has(path!)) {
        seen.add(path!);
        const res = await request.get(base() + path, { maxRedirects: 5 });
        if (res.status() >= 400) broken.push(`${route.path} → ${href} (${res.status()})`);
      }
      if (hash) {
        await page.goto(base() + path);
        if (!(await page.locator(`[id="${hash}"]`).count())) broken.push(`${route.path} → ${href} (no #${hash})`);
        await page.goto(base() + route.path);
      }
    }
  }
  expect(broken).toEqual([]);
});

for (const width of [360, 390, 1280]) {
  test(`footer wordmark shows in full and shines at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base() + "/sign-in");
    const mark = page.locator("[data-wordmark]");
    await mark.scrollIntoViewIfNeeded();
    const box = (await mark.boundingBox())!;
    const footer = (await page.locator("footer").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(footer.y + footer.height + 1);
    expect(await mark.evaluate((el) => getComputedStyle(el).animationName)).toBe("wm");
  });
}

/** Visible text whose colour is too close to the background behind it (contrast below 3:1). */
async function faintText(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    type Rgba = [number, number, number, number];
    const parse = (c: string): Rgba | null => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m?.[1]) return null;
      const [r = "0", g = "0", b = "0", a = "1"] = m[1].split(/[ ,/]+/).filter(Boolean);
      return [Number(r), Number(g), Number(b), Number(a)];
    };
    const lum = ([r = 0, g = 0, b = 0]: number[]): number => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const backdrop = (el: Element | null): Rgba | null => {
      for (let n = el; n; n = n.parentElement) {
        if (getComputedStyle(n).backgroundImage.includes("gradient")) return null;
        const bg = parse(getComputedStyle(n).backgroundColor);
        if (bg && bg[3] > 0.5) return bg;
      }
      return [14, 15, 28, 1];
    };
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const text = (t.textContent ?? "").trim();
      const el = t.parentElement;
      if (!text || !el || el.closest("[aria-hidden='true'], script, style, input")) continue;
      const style = getComputedStyle(el);
      if (style.visibility !== "visible" || el.getClientRects().length === 0) continue;
      if (el.closest("[style*='opacity: 0']")) continue;
      const fg = parse(style.color)!;
      const bg = backdrop(el);
      if (!bg) continue;
      const mix = [0, 1, 2].map((i) => (fg[i] ?? 0) * fg[3] + (bg[i] ?? 0) * (1 - fg[3]));
      const a = lum(mix);
      const b = lum(bg);
      if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 3) out.push(text.slice(0, 50));
    }
    return out;
  });
}

for (const width of [390, 1280]) {
  test.describe(`text contrast at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    for (const path of ROUTES.map((r) => r.path)) {
      test(`${path} has no faint text`, async ({ page }) => {
        await page.goto(base() + path);
        expect(await faintText(page)).toEqual([]);
      });
    }
  });
}

test("footer links line up with their column headings", async ({ page }) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base() + "/sign-in");
    const indented = await page.evaluate(() =>
      [...document.querySelectorAll("[data-footer-col] a")]
        .filter((a) => parseFloat(getComputedStyle(a).paddingLeft) > 0)
        .map((a) => a.textContent),
    );
    expect(indented).toEqual([]);
  }
});

/** Headings, buttons, tabs, chips and labels whose words are not in Title Case. */
async function notTitleCase(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const small = new Set("a an the and but or nor for so yet as at by in of on to up via per vs".split(" "));
    const sel = "h1, h2, h3, h4, button, a.b, nav a, footer a, .chip, .pk, .ml, label, th, [role=tab]";
    const out = new Set<string>();
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest("[aria-hidden='true']") || getComputedStyle(el).textTransform === "uppercase") continue;
      if (el.getClientRects().length === 0) continue;
      const text = el.innerText.replace(/\s+/g, " ").trim();
      if (!text || /@|:\/\//.test(text)) continue;
      const words = text.split(" ");
      const bad = words.some((w, i) => {
        const core = w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, "");
        if (!core || /^[^A-Za-z]/.test(w.replace(/^["“(]/, ""))) return false;
        // The brand name is written in lowercase on purpose.
        if (core === "prepwon" || core === "prepwon's") return false;
        if (i > 0 && small.has(core.toLowerCase()) && !/[.:?!]$/.test(words[i - 1] ?? "")) return false;
        return core.split("-").some((part) => part.length > 0 && part[0] !== part[0]!.toUpperCase());
      });
      if (bad) out.add(text.slice(0, 60));
    }
    return [...out];
  });
}

for (const path of ROUTES.map((r) => r.path)) {
  test(`${path} headings, buttons and labels are in Title Case`, async ({ page }) => {
    await page.goto(base() + path);
    expect(await notTitleCase(page)).toEqual([]);
  });
}

for (const width of [360, 390]) {
  test.describe(`no sideways scrolling at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });
    for (const path of ROUTES.map((r) => r.path)) {
      test(`${path} fits the screen`, async ({ page }) => {
        await page.goto(base() + path);
        const wide = await page.evaluate(() => {
          const out: string[] = [];
          if (document.documentElement.scrollWidth > window.innerWidth) out.push("page");
          for (const el of document.querySelectorAll<HTMLElement>("body *")) {
            const o = getComputedStyle(el).overflowX;
            if ((o === "auto" || o === "scroll") && el.scrollWidth > el.clientWidth + 1) {
              out.push(`${el.tagName.toLowerCase()}: ${(el.innerText || "").trim().slice(0, 40)}`);
            }
          }
          return out;
        });
        expect(wide).toEqual([]);
      });

      test(`${path} keeps text inside its cards`, async ({ page }) => {
        await page.goto(base() + path);
        const spilled = await page.evaluate(() => {
          const out: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>("body *")) {
            if (el.children.length || !(el.innerText || "").trim()) continue;
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height) continue;
            let card = el.parentElement;
            while (card && !(parseFloat(getComputedStyle(card).borderRightWidth) > 0 && parseFloat(getComputedStyle(card).borderLeftWidth) > 0)) card = card.parentElement;
            if (!card || card === document.body) continue;
            const c = card.getBoundingClientRect();
            if (r.right > c.right + 1 || r.left < c.left - 1) out.push(el.innerText.trim().slice(0, 40));
          }
          return out;
        });
        expect(spilled).toEqual([]);
      });
    }
  });
}

test("the header, menus and footer lead to the website", async ({ page }) => {
  await page.goto(base() + "/sign-in");
  await expect(page.getByRole("link", { name: "prepwon home" }).first()).toHaveAttribute("href", SITE);
  await expect(page.locator("header").getByRole("link", { name: "Start free" }).first()).toHaveAttribute("href", `${SITE}/start`);
  const nav = page.locator("header nav").first();
  for (const [name, path] of [["Product", "/product"], ["Who It's For", "/who-its-for"], ["Integrations", "/integrations"]]) {
    await nav.getByRole("button", { name, exact: true }).hover();
    await expect(nav.locator(`a[href="${SITE}${path}"]`).last()).toBeVisible();
  }
  for (const href of await page.locator("[data-footer-col] a").evaluateAll((as) => as.map((a) => a.getAttribute("href"))))
    expect(href).toMatch(/^https:\/\//);
});

test("the bare address opens the app, which asks a signed-out person to sign in", async ({ page }) => {
  await page.goto(base() + "/");
  expect(new URL(page.url()).pathname).toBe("/sign-in");
});

test("old website addresses forward to the website, query included", async ({ request }) => {
  for (const [from, to, status] of [
    ["/product", "/product", 308],
    ["/who-its-for", "/who-its-for", 308],
    ["/integrations", "/integrations", 308],
    ["/start?ref=x", "/start?ref=x", 308],
    ["/pricing", "/start", 307],
  ] as const) {
    const res = await request.get(base() + from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(status);
    expect(res.headers().location, from).toBe(SITE + to);
  }
});

test("the Windows app and its updates come from the newest release", async ({ request }) => {
  for (const file of ["Prepwon-Setup.exe", "latest.yml"]) {
    const res = await request.get(`${base()}/desktop/${file}`, { maxRedirects: 0 });
    expect(res.status(), file).toBe(307);
    expect(res.headers().location, file).toBe(`https://github.com/hamchowderr/prepwon/releases/latest/download/${file}`);
  }
});
