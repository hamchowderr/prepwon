import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  APPEARANCE_SCRIPT,
  type Appearance,
  COLORS,
  COOKIE,
  DEFAULT_APPEARANCE,
  DISPLAY_FONTS,
  FONTS,
  LOOK_ATTRIBUTES,
  LOOK_VARS,
  look,
  MODES,
  OLD_STORAGE_KEY,
  PRESETS,
  parseAppearance,
  RADII,
  randomAppearance,
  randomCollapse,
  SCALES,
  serializeAppearance,
} from "@/lib/appearance";

const LOOK: Appearance = {
  preset: "slate",
  mode: "light",
  color: "teal",
  chart: "violet",
  radius: "xl",
  scale: "lg",
  font: "inter",
  displayFont: "outfit",
  layout: "centered",
  sidebarVariant: "floating",
  sidebarCollapsible: "offcanvas",
};

/** A random source that returns the given numbers in turn. */
const sequence = (values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length] as number;
};

describe("parseAppearance", () => {
  it("reads a saved look, plain or from the cookie's encoded form", () => {
    expect(parseAppearance(JSON.stringify(LOOK))).toEqual(LOOK);
    expect(parseAppearance(serializeAppearance(LOOK))).toEqual(LOOK);
  });

  it("moves what the first version saved to the new settings", () => {
    expect(
      parseAppearance('{"theme":"mist","accent":"green","size":"xs","sidebar":"floating","collapse":"offcanvas","font":"inter"}'),
    ).toEqual({
      ...DEFAULT_APPEARANCE,
      preset: "slate",
      mode: "light",
      color: "green",
      scale: "sm",
      sidebarVariant: "floating",
      sidebarCollapsible: "offcanvas",
      font: "inter",
    });
    expect(parseAppearance('{"theme":"paper"}')).toEqual({ ...DEFAULT_APPEARANCE, mode: "light" });
    // The first version's fonts are not offered any more.
    expect(parseAppearance('{"font":"plex"}')).toEqual(DEFAULT_APPEARANCE);
  });

  it("falls back to the defaults for junk", () => {
    for (const raw of [null, "", "not json", "[1]", "%7Bbroken", '{"preset":"neon","radius":"huge","mode":3}'])
      expect(parseAppearance(raw)).toEqual(DEFAULT_APPEARANCE);
  });
});

describe("look", () => {
  it("sets only the preset and mode attributes for the default look", () => {
    const { attributes, vars } = look(DEFAULT_APPEARANCE);
    expect(Object.fromEntries(Object.entries(attributes).filter(([, v]) => v !== null))).toEqual({
      "data-pw-preset": "default",
      "data-pw-mode": "dark",
    });
    expect(vars["--pw-bg"]).toBe("#12131f");
    expect(vars["--pw-accent"]).toBe("#f2b89a");
    expect(vars["--chart-1"]).toBeUndefined();
  });

  it("writes every chosen setting as an attribute", () => {
    expect(look(LOOK).attributes).toEqual({
      "data-pw-preset": "slate",
      "data-pw-mode": "light",
      "data-pw-color": "teal",
      "data-pw-chart": "violet",
      "data-pw-radius": "xl",
      "data-pw-scale": "lg",
      "data-pw-font": "inter",
      "data-pw-display-font": "outfit",
      "data-pw-layout": "centered",
    });
  });

  it("uses shade 600 of the theme colour for the accent and shades 600 to 200 for the charts", () => {
    const teal = COLORS.find((c) => c.id === "teal");
    const violet = COLORS.find((c) => c.id === "violet");
    const { vars } = look(LOOK);
    expect(vars["--pw-accent"]).toBe(teal?.shades[0]);
    expect(vars["--pw-on-accent"]).toBe("#ffffff");
    expect(vars["--pw-hl"]).toBe(`color-mix(in oklab, ${teal?.shades[0]} 15%, transparent)`);
    expect([1, 2, 3, 4, 5].map((n) => vars[`--chart-${n}`])).toEqual(violet?.shades);
  });

  it("gives every preset a full palette in both modes", () => {
    for (const p of PRESETS)
      for (const m of MODES) {
        const { vars } = look({ ...DEFAULT_APPEARANCE, preset: p.id, mode: m.id });
        for (const name of LOOK_VARS.filter((v) => v.startsWith("--pw-"))) expect(vars[name], `${p.id} ${m.id} ${name}`).toBeTruthy();
      }
  });

  it("lists every attribute and variable a look can set, so leaving the app clears them", () => {
    expect(LOOK_ATTRIBUTES.sort()).toEqual(Object.keys(look(LOOK).attributes).sort());
    for (const name of Object.keys(look(LOOK).vars)) expect(LOOK_VARS).toContain(name);
  });
});

describe("randomAppearance", () => {
  it("picks a theme colour, chart colours next to it, and the other settings, keeping light or dark", () => {
    for (let n = 0; n < 200; n++) {
      const next = randomAppearance({ ...LOOK, mode: "light" });
      expect(next.mode).toBe("light");
      expect(next.preset).toBe("default");
      const color = COLORS.findIndex((c) => c.id === next.color);
      const chart = COLORS.findIndex((c) => c.id === next.chart);
      const distance = Math.min(Math.abs(color - chart), COLORS.length - Math.abs(color - chart));
      expect(color).toBeGreaterThanOrEqual(0);
      expect(distance).toBeLessThanOrEqual(2);
      expect(FONTS.map((f) => f.id)).toContain(next.font);
      expect(DISPLAY_FONTS.map((f) => f.id)).toContain(next.displayFont);
      expect(RADII.map((r) => r.id)).toContain(next.radius);
      expect(SCALES.map((s) => s.id)).toContain(next.scale);
    }
  });

  it("wraps the chart colour around the colour wheel", () => {
    // First colour, then an offset of -2 (index 0 of [-2, -1, 0, 0, 1, 2]).
    const next = randomAppearance(DEFAULT_APPEARANCE, sequence([0, 0]));
    expect(next.color).toBe(COLORS[0]?.id);
    expect(next.chart).toBe(COLORS[COLORS.length - 2]?.id);
  });

  it("collapses the sidebar one of three ways", () => {
    expect([0, 0.5, 0.99].map((x) => randomCollapse(() => x))).toEqual(["expanded", "icon", "offcanvas"]);
  });
});

describe("the pre-paint script", () => {
  function run(cookie: string, stored: string | null = null) {
    const attributes: Record<string, string> = {};
    const vars: Record<string, string> = {};
    const doc = {
      cookie,
      documentElement: {
        setAttribute: (k: string, v: string) => {
          attributes[k] = v;
        },
        style: {
          setProperty: (k: string, v: string) => {
            vars[k] = v;
          },
        },
      },
    };
    const storage = { getItem: (key: string) => (key === OLD_STORAGE_KEY ? stored : null) };
    new Function("localStorage", "document", APPEARANCE_SCRIPT)(storage, doc);
    return { attributes, vars };
  }
  const expected = (a: Appearance) => {
    const l = look(a);
    return { attributes: Object.fromEntries(Object.entries(l.attributes).filter(([, v]) => v !== null)), vars: l.vars };
  };

  it("sets the same attributes and variables as look() for every option", () => {
    for (const p of PRESETS)
      for (const m of MODES)
        for (const color of ["default", ...COLORS.map((c) => c.id)] as Appearance["color"][]) {
          const a = { ...LOOK, preset: p.id, mode: m.id, color, chart: color };
          expect(run(`other=1; ${COOKIE}=${serializeAppearance(a)}`)).toEqual(expected(a));
        }
    for (const font of FONTS.map((f) => f.id))
      for (const displayFont of DISPLAY_FONTS.map((f) => f.id)) {
        const a = { ...DEFAULT_APPEARANCE, font, displayFont };
        expect(run(`${COOKIE}=${serializeAppearance(a)}`)).toEqual(expected(a));
      }
  });

  it("reads the first version's saved look when there is no cookie, and ignores junk", () => {
    expect(run("", '{"theme":"paper","accent":"green"}')).toEqual(expected({ ...DEFAULT_APPEARANCE, mode: "light", color: "green" }));
    expect(run(`${COOKIE}=%7Bbroken`)).toEqual(expected(DEFAULT_APPEARANCE));
  });
});

describe("theme colours", () => {
  it("match Tailwind's palette, shades 600 to 200", () => {
    const css = readFileSync(new URL("../../../node_modules/tailwindcss/theme.css", import.meta.url), "utf8");
    for (const c of COLORS)
      [600, 500, 400, 300, 200].forEach((shade, i) => {
        expect(css, `${c.id}-${shade}`).toContain(`--color-${c.id}-${shade}: ${c.shades[i]};`);
      });
  });
});

describe("globals.css", () => {
  const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");

  it("has a rule for every font, display font, radius and scale", () => {
    for (const f of FONTS) expect(css).toContain(`:root[data-pw-font="${f.id}"] { --pw-font-sans: var(--font-${f.id})`);
    for (const f of DISPLAY_FONTS)
      expect(css).toContain(`:root[data-pw-display-font="${f.id}"] { --pw-font-display: var(--font-${f.id})`);
    for (const r of RADII) expect(css).toContain(`:root[data-pw-radius="${r.id}"] { --pw-r:`);
    for (const s of SCALES.filter((x) => x.id !== "none")) expect(css).toContain(`:root[data-pw-scale="${s.id}"] {`);
  });

  it("loads every font it names", () => {
    const fonts = readFileSync(new URL("../src/lib/app-fonts.ts", import.meta.url), "utf8");
    for (const f of [...FONTS, ...DISPLAY_FONTS]) expect(fonts).toContain(`variable: "--font-${f.id}"`);
  });
});
