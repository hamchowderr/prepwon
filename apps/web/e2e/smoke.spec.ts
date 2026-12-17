import { expect, test, type Page } from "@playwright/test";

const ROUTES = [
  { path: "/", heading: /Turn booked calls into\s+signed\s+clients\./i },
  { path: "/product", heading: /From a Booking to a\s+Better\s+Sales Call\./i },
  { path: "/who-its-for", heading: /Made for the people who build\./i },
  { path: "/integrations", heading: /Works with the tools you already use\./i },
  { path: "/start", heading: /Start free/i },
];

const NAV = [
  { name: "Product", path: "/product" },
  { name: "Who It's For", path: "/who-its-for" },
  { name: "Integrations", path: "/integrations" },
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

test("header menus open a panel that leads to each page", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(base() + "/");
  for (const link of NAV) {
    const nav = page.locator("header nav").first();
    await nav.getByRole("button", { name: link.name, exact: true }).click();
    const overview = nav.getByRole("link", { name: new RegExp(`^See ${link.name === "Product" ? "How It Works" : link.name}`) });
    await expect(overview).toBeVisible();
    await overview.click();
    await expect(page).toHaveURL(base() + link.path);
    await expect(
      page.locator("header nav").first().getByRole("button", { name: link.name, exact: true }),
    ).toHaveAttribute("aria-current", "page");
  }
  await expect(page.locator("header").getByRole("link", { name: "Sign in" }).first()).toHaveAttribute(
    "href",
    "/sign-in",
  );
  expect(errors).toEqual([]);
});

test("every header menu entry points at a page or section that exists", async ({ page }) => {
  await page.goto(base() + "/");
  const nav = page.locator("header nav").first();
  const hrefs = new Set<string>();
  for (const link of NAV) {
    // A hover that lands before the page hydrates opens nothing: hover again until the menu shows.
    await expect(async () => {
      await page.mouse.move(0, 0);
      await nav.getByRole("button", { name: link.name, exact: true }).hover();
      await expect(nav.locator(`a[href="${link.path}"]`).last()).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    for (const h of await nav.locator("a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")!)))
      hrefs.add(h);
  }
  expect(hrefs.size).toBe(11);
  for (const href of hrefs) {
    const [path, hash] = href.split("#");
    await page.goto(base() + (path || "/"));
    if (hash) await expect(page.locator(`#${hash}`)).toHaveCount(1);
  }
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
  await form.getByRole("button", { name: /Start free/i }).click();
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

for (const width of [360, 390, 1280]) {
  test(`hero checks sit on one line, centred, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(base() + "/");
    const row = page.getByRole("list", { name: "Free to start" });
    const boxes = await row.evaluate((ul) =>
      [...ul.children].map((li) => {
        const r = li.getBoundingClientRect();
        return { top: Math.round(r.top), left: r.left, right: r.right };
      }),
    );
    expect(new Set(boxes.map((b) => b.top)).size).toBe(1);
    expect(Math.max(...boxes.map((b) => b.right))).toBeLessThanOrEqual(width - 16);
    const ul = (await row.boundingBox())!;
    const leftGap = Math.min(...boxes.map((b) => b.left)) - ul.x;
    const rightGap = ul.x + ul.width - Math.max(...boxes.map((b) => b.right));
    expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(2);
  });
}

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

test("/pricing redirects to the start page during the beta", async ({ page }) => {
  await page.goto(base() + "/pricing");
  expect(new URL(page.url()).pathname).toBe("/start");
});

for (const width of [360, 390, 1280]) {
  test(`footer wordmark shows in full and shines at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base() + "/");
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
    for (const path of [...ROUTES.map((r) => r.path), "/sign-in"]) {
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
    await page.goto(base() + "/");
    const indented = await page.evaluate(() =>
      [...document.querySelectorAll("[data-footer-col] a")]
        .filter((a) => parseFloat(getComputedStyle(a).paddingLeft) > 0)
        .map((a) => a.textContent),
    );
    expect(indented).toEqual([]);
  }
});

for (const width of [390, 1280]) {
  test(`switching industry keeps the page where it is at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base() + "/");
    for (const id of ["hvac", "spa", "law"]) {
      const label = page.locator(`label[for="ind-${id}"]`).last();
      await label.scrollIntoViewIfNeeded();
      const before = (await label.boundingBox())!.y;
      await label.click();
      await expect(page.locator(`#ind-${id}`)).toBeChecked();
      await page.waitForTimeout(150);
      const after = (await label.boundingBox())!.y;
      expect(Math.abs(after - before)).toBeLessThan(5);
    }
  });
}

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

for (const path of [...ROUTES.map((r) => r.path), "/sign-in"]) {
  test(`${path} headings, buttons and labels are in Title Case`, async ({ page }) => {
    await page.goto(base() + path);
    expect(await notTitleCase(page)).toEqual([]);
  });
}

for (const width of [360, 390]) {
  test.describe(`no sideways scrolling at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });
    for (const path of [...ROUTES.map((r) => r.path), "/sign-in"]) {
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

test("home report section walks through five sources and lights the report row each fills", async ({ page }) => {
  await page.goto(base() + "/");
  const frames = page.locator(".x-dental [data-src-frame]");
  await expect(frames).toHaveCount(5);
  const all = await page.locator(".x-dental [data-src-frame] > div:first-child b").allInnerTexts();
  expect(all).toEqual(["Their Website", "Their Prices", "Their Reviews", "Dental Practice Industry Data", "Your Services"]);
  await expect(page.locator(".x-dental .src-hl")).toHaveCount(4 * 2 + 1);
});

test("Who It's For speaks only to automation and AI agencies", async ({ page }) => {
  await page.goto(base() + "/who-its-for");
  for (const id of ["agencies", "ai-automation", "voice", "solo", "teams"]) {
    await expect(page.locator(`#${id}`)).toHaveCount(1);
  }
  await expect(page.getByRole("heading", { name: /Not Every Gap Needs AI\./ })).toBeVisible();
  const tags = await page.locator("main").getByText(/^(Fixed Steps|AI Step)$/).allInnerTexts();
  expect(tags).toContain("Fixed Steps");
  expect(tags).toContain("AI Step");
  const text = (await page.locator("main").innerText()).toLowerCase();
  expect(text).not.toContain("ai agent agenc");
  for (const old of ["founder-led", "advisors", "chambers", "consultants", "small sales teams"]) {
    expect(text, `page still mentions ${old}`).not.toContain(old);
  }
  await page.goto(base() + "/");
  const home = (await page.locator("main").innerText()).toLowerCase();
  for (const old of ["founder-led", "advisors", "chambers"]) {
    expect(home, `home still mentions ${old}`).not.toContain(old);
  }
});
