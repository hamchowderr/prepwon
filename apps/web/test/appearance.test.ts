import { describe, expect, it } from "vitest";
import {
  ACCENTS,
  APPEARANCE_SCRIPT,
  type Appearance,
  appearanceAttributes,
  COOKIE,
  DEFAULT_APPEARANCE,
  FONTS,
  LAYOUTS,
  OLD_STORAGE_KEY,
  parseAppearance,
  RADII,
  randomAppearance,
  serializeAppearance,
  SIZES,
  THEMES,
} from "@/lib/appearance";

const LOOK: Appearance = {
  theme: "mist",
  accent: "teal",
  radius: "xl",
  size: "lg",
  font: "inter",
  sidebar: "floating",
  collapse: "offcanvas",
  layout: "centered",
};

describe("parseAppearance", () => {
  it("reads a saved look, plain or from the cookie's encoded form", () => {
    expect(parseAppearance(JSON.stringify(LOOK))).toEqual(LOOK);
    expect(parseAppearance(serializeAppearance(LOOK))).toEqual(LOOK);
  });

  it("keeps what an earlier version saved and fills in the rest", () => {
    expect(parseAppearance('{"theme":"paper","accent":"green","size":"lg"}')).toEqual({
      ...DEFAULT_APPEARANCE,
      theme: "paper",
      accent: "green",
      size: "lg",
    });
  });

  it("falls back to the default for missing, unknown or broken values", () => {
    expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance("not json")).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance("[1]")).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance('{"theme":"neon","accent":"rust","radius":"huge","sidebar":"top"}')).toEqual(DEFAULT_APPEARANCE);
  });
});

describe("appearanceAttributes", () => {
  it("always sets the theme and its mode, and leaves defaults off", () => {
    expect(appearanceAttributes(DEFAULT_APPEARANCE)).toEqual({
      "data-pw-theme": "night",
      "data-pw-mode": "dark",
      "data-pw-accent": null,
      "data-pw-radius": null,
      "data-pw-size": null,
      "data-pw-font": null,
      "data-pw-layout": null,
    });
    expect(appearanceAttributes(LOOK)).toEqual({
      "data-pw-theme": "mist",
      "data-pw-mode": "light",
      "data-pw-accent": "teal",
      "data-pw-radius": "xl",
      "data-pw-size": "lg",
      "data-pw-font": "inter",
      "data-pw-layout": "centered",
    });
  });

  it("gives every theme a mode the CSS knows", () => {
    for (const t of THEMES) expect(["dark", "light"]).toContain(appearanceAttributes({ ...DEFAULT_APPEARANCE, theme: t.id })["data-pw-mode"]);
  });
});

describe("randomAppearance", () => {
  it("changes the look but keeps size, collapse and width", () => {
    const current = { ...DEFAULT_APPEARANCE, size: "xs", collapse: "offcanvas", layout: "centered" } as const;
    const next = randomAppearance(current, () => 0.99);
    expect(next).toEqual({
      ...current,
      theme: THEMES.at(-1)!.id,
      accent: ACCENTS.at(-1)!.id,
      radius: RADII.at(-1)!.id,
      font: FONTS.at(-1)!.id,
      sidebar: "floating",
    });
    expect(randomAppearance(current, () => 0)).toMatchObject({ theme: "night", accent: "default", radius: "none" });
  });
});

describe("the pre-paint script", () => {
  function run(cookie: string, stored: string | null = null) {
    const attrs: Record<string, string> = {};
    const doc = { cookie, documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } };
    const storage = { getItem: (key: string) => (key === OLD_STORAGE_KEY ? stored : null) };
    new Function("localStorage", "document", APPEARANCE_SCRIPT)(storage, doc);
    return attrs;
  }
  const expected = (a: Appearance) =>
    Object.fromEntries(Object.entries(appearanceAttributes(a)).filter(([, v]) => v !== null));

  it("applies the same attributes as appearanceAttributes for every option", () => {
    for (const theme of THEMES.map((t) => t.id))
      for (const accent of ACCENTS.map((a) => a.id))
        for (const radius of RADII.map((r) => r.id))
          for (const size of SIZES.map((s) => s.id)) {
            const look = { ...LOOK, theme, accent, radius, size };
            expect(run(`other=1; ${COOKIE}=${serializeAppearance(look)}`)).toEqual(expected(look));
          }
    for (const font of FONTS.map((f) => f.id))
      for (const layout of LAYOUTS.map((l) => l.id)) {
        const look = { ...DEFAULT_APPEARANCE, font, layout };
        expect(run(`${COOKIE}=${serializeAppearance(look)}`)).toEqual(expected(look));
      }
  });

  it("reads an earlier version's saved look when there is no cookie, and ignores junk", () => {
    expect(run("", '{"theme":"paper","accent":"green"}')).toEqual(
      expected({ ...DEFAULT_APPEARANCE, theme: "paper", accent: "green" }),
    );
    expect(run(`${COOKIE}=%7Bbroken`)).toEqual({});
    expect(run(`${COOKIE}=${encodeURIComponent('{"theme":"neon","radius":"huge"}')}`)).toEqual(expected(DEFAULT_APPEARANCE));
  });
});

describe("globals.css", () => {
  it("draws each accent with the same colours the Customize swatches show", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
    for (const a of ACCENTS.filter((x) => x.id !== "default")) {
      const block = css.match(new RegExp(`\\[data-pw-accent="${a.id}"\\] \\{([^}]*)\\}`))?.[1] ?? "";
      expect(block, a.id).toContain(`--pw-accent-dark: ${a.dark};`);
      expect(block, a.id).toContain(`--pw-accent-light: ${a.light};`);
    }
    for (const t of THEMES.filter((x) => x.id !== "night")) expect(css).toContain(`:root[data-pw-theme="${t.id}"] {`);
  });
});
