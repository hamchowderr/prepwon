/**
 * How the app looks for this person, with the same controls as a dashboard
 * theme customizer: preset, light or dark, theme colour, chart colours, font,
 * display font, scale, radius, content layout and the sidebar's variant and
 * collapse. Saved in a cookie, so the server draws the sidebar the chosen way;
 * `lookOf` turns it into <html> attributes and CSS variables, and the same
 * function runs as the pre-paint script so nothing flashes.
 */

const TOKENS = [
  "bg",
  "surface",
  "panel",
  "line",
  "ink",
  "ink2",
  "ink3",
  "accent",
  "on-accent",
  "hl",
  "bar",
  "good",
  "good-bg",
  "warn",
  "warn-bg",
] as const;
type Token = (typeof TOKENS)[number];
type Palette = Record<Token, string>;

const tokens = (values: string[]): Palette => Object.fromEntries(TOKENS.map((t, i) => [t, values[i]])) as Palette;

/** A dark and a light palette from one hue (OKLCH), for the presets that are not hand-picked. */
function fromHue(h: number, c: number): { dark: Palette; light: Palette } {
  const o = (l: number, ch: number) => `oklch(${l} ${ch} ${h})`;
  const darkAccent = o(0.8, c);
  const lightAccent = o(0.47, c);
  return {
    dark: tokens([
      o(0.17, 0.02),
      o(0.195, 0.022),
      o(0.225, 0.024),
      o(0.31, 0.03),
      o(0.95, 0.01),
      o(0.83, 0.02),
      o(0.69, 0.025),
      darkAccent,
      o(0.17, 0.02),
      `color-mix(in oklab, ${darkAccent} 14%, transparent)`,
      o(0.83, 0.02),
      "oklch(0.82 0.11 155)",
      "color-mix(in oklab, oklch(0.82 0.11 155) 12%, transparent)",
      "oklch(0.83 0.1 70)",
      "color-mix(in oklab, oklch(0.83 0.1 70) 12%, transparent)",
    ]),
    light: tokens([
      o(0.975, 0.012),
      o(0.995, 0.005),
      o(0.955, 0.015),
      o(0.9, 0.02),
      o(0.22, 0.03),
      o(0.37, 0.035),
      o(0.5, 0.03),
      lightAccent,
      "#ffffff",
      `color-mix(in oklab, ${lightAccent} 9%, transparent)`,
      lightAccent,
      "#2f6b45",
      "#ecf4ec",
      "#8a2f1c",
      "#f7e7de",
    ]),
  };
}

const NIGHT = tokens([
  "#12131f",
  "#171828",
  "#1c1d30",
  "#2c2d44",
  "#f2eee6",
  "#c3c1d3",
  "#9896ad",
  "#f2b89a",
  "#14151f",
  "rgba(242, 184, 154, 0.14)",
  "#c3c1d3",
  "#8fd1a5",
  "rgba(143, 209, 165, 0.12)",
  "#f2b89a",
  "rgba(242, 184, 154, 0.12)",
]);
const PAPER = tokens([
  "#fbf6ee",
  "#fffefa",
  "#f6f0e6",
  "#e2dccf",
  "#1e2033",
  "#3d3f55",
  "#5e5c6e",
  "#3b426d",
  "#fbf6ee",
  "rgba(59, 66, 109, 0.08)",
  "#3b426d",
  "#2f6b45",
  "#eef6f0",
  "#6b2f22",
  "#f8ebe4",
]);

/** Colour presets, each with a dark and a light palette. Default is Prepwon's own Night and Paper. */
export const PRESETS = [
  { id: "default", label: "Default", dark: NIGHT, light: PAPER },
  {
    id: "slate",
    label: "Slate",
    dark: tokens([
      "#0f1419",
      "#151b22",
      "#1b232c",
      "#2a3541",
      "#e8edf2",
      "#b8c2cc",
      "#8b97a3",
      "#7cc4f2",
      "#0b1218",
      "rgba(124, 196, 242, 0.14)",
      "#b8c2cc",
      "#86d3a6",
      "rgba(134, 211, 166, 0.12)",
      "#f2c27c",
      "rgba(242, 194, 124, 0.12)",
    ]),
    light: tokens([
      "#f5f7fa",
      "#ffffff",
      "#eef2f6",
      "#dbe2ea",
      "#18202b",
      "#364253",
      "#5a6676",
      "#2c5c9a",
      "#ffffff",
      "rgba(44, 92, 154, 0.08)",
      "#2c5c9a",
      "#2f6b45",
      "#eaf5ee",
      "#7a3b12",
      "#f9eee4",
    ]),
  },
  { id: "forest", label: "Forest", ...fromHue(155, 0.1) },
  { id: "sand", label: "Sand", ...fromHue(60, 0.11) },
  { id: "rose", label: "Rose", ...fromHue(10, 0.14) },
  { id: "ocean", label: "Ocean", ...fromHue(230, 0.12) },
  { id: "sunset", label: "Sunset", ...fromHue(40, 0.15) },
  { id: "lavender", label: "Lavender", ...fromHue(295, 0.13) },
] as const satisfies readonly { id: string; label: string; dark: Palette; light: Palette }[];

export const MODES = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
] as const;

/**
 * Tailwind's palette, shades 600 to 200 (tailwindcss/theme.css; a test checks
 * they match). Theme colour uses 600; chart colours use 600 down to 200.
 */
export const COLORS = [
  { id: "red", label: "Red", shades: ["oklch(57.7% 0.245 27.325)", "oklch(63.7% 0.237 25.331)", "oklch(70.4% 0.191 22.216)", "oklch(80.8% 0.114 19.571)", "oklch(88.5% 0.062 18.334)"] },
  { id: "orange", label: "Orange", shades: ["oklch(64.6% 0.222 41.116)", "oklch(70.5% 0.213 47.604)", "oklch(75% 0.183 55.934)", "oklch(83.7% 0.128 66.29)", "oklch(90.1% 0.076 70.697)"] },
  { id: "amber", label: "Amber", shades: ["oklch(66.6% 0.179 58.318)", "oklch(76.9% 0.188 70.08)", "oklch(82.8% 0.189 84.429)", "oklch(87.9% 0.169 91.605)", "oklch(92.4% 0.12 95.746)"] },
  { id: "yellow", label: "Yellow", shades: ["oklch(68.1% 0.162 75.834)", "oklch(79.5% 0.184 86.047)", "oklch(85.2% 0.199 91.936)", "oklch(90.5% 0.182 98.111)", "oklch(94.5% 0.129 101.54)"] },
  { id: "lime", label: "Lime", shades: ["oklch(64.8% 0.2 131.684)", "oklch(76.8% 0.233 130.85)", "oklch(84.1% 0.238 128.85)", "oklch(89.7% 0.196 126.665)", "oklch(93.8% 0.127 124.321)"] },
  { id: "green", label: "Green", shades: ["oklch(62.7% 0.194 149.214)", "oklch(72.3% 0.219 149.579)", "oklch(79.2% 0.209 151.711)", "oklch(87.1% 0.15 154.449)", "oklch(92.5% 0.084 155.995)"] },
  { id: "emerald", label: "Emerald", shades: ["oklch(59.6% 0.145 163.225)", "oklch(69.6% 0.17 162.48)", "oklch(76.5% 0.177 163.223)", "oklch(84.5% 0.143 164.978)", "oklch(90.5% 0.093 164.15)"] },
  { id: "teal", label: "Teal", shades: ["oklch(60% 0.118 184.704)", "oklch(70.4% 0.14 182.503)", "oklch(77.7% 0.152 181.912)", "oklch(85.5% 0.138 181.071)", "oklch(91% 0.096 180.426)"] },
  { id: "cyan", label: "Cyan", shades: ["oklch(60.9% 0.126 221.723)", "oklch(71.5% 0.143 215.221)", "oklch(78.9% 0.154 211.53)", "oklch(86.5% 0.127 207.078)", "oklch(91.7% 0.08 205.041)"] },
  { id: "sky", label: "Sky", shades: ["oklch(58.8% 0.158 241.966)", "oklch(68.5% 0.169 237.323)", "oklch(74.6% 0.16 232.661)", "oklch(82.8% 0.111 230.318)", "oklch(90.1% 0.058 230.902)"] },
  { id: "blue", label: "Blue", shades: ["oklch(54.6% 0.245 262.881)", "oklch(62.3% 0.214 259.815)", "oklch(70.7% 0.165 254.624)", "oklch(80.9% 0.105 251.813)", "oklch(88.2% 0.059 254.128)"] },
  { id: "indigo", label: "Indigo", shades: ["oklch(51.1% 0.262 276.966)", "oklch(58.5% 0.233 277.117)", "oklch(67.3% 0.182 276.935)", "oklch(78.5% 0.115 274.713)", "oklch(87% 0.065 274.039)"] },
  { id: "violet", label: "Violet", shades: ["oklch(54.1% 0.281 293.009)", "oklch(60.6% 0.25 292.717)", "oklch(70.2% 0.183 293.541)", "oklch(81.1% 0.111 293.571)", "oklch(89.4% 0.057 293.283)"] },
  { id: "purple", label: "Purple", shades: ["oklch(55.8% 0.288 302.321)", "oklch(62.7% 0.265 303.9)", "oklch(71.4% 0.203 305.504)", "oklch(82.7% 0.119 306.383)", "oklch(90.2% 0.063 306.703)"] },
  { id: "fuchsia", label: "Fuchsia", shades: ["oklch(59.1% 0.293 322.896)", "oklch(66.7% 0.295 322.15)", "oklch(74% 0.238 322.16)", "oklch(83.3% 0.145 321.434)", "oklch(90.3% 0.076 319.62)"] },
  { id: "pink", label: "Pink", shades: ["oklch(59.2% 0.249 0.584)", "oklch(65.6% 0.241 354.308)", "oklch(71.8% 0.202 349.761)", "oklch(82.3% 0.12 346.018)", "oklch(89.9% 0.061 343.231)"] },
  { id: "rose", label: "Rose", shades: ["oklch(58.6% 0.253 17.585)", "oklch(64.5% 0.246 16.439)", "oklch(71.2% 0.194 13.428)", "oklch(81% 0.117 11.638)", "oklch(89.2% 0.058 10.001)"] },
] as const;
export const CHART_SHADES = [600, 500, 400, 300, 200] as const;

export const RADII = [
  { id: "none", label: "None" },
  { id: "sm", label: "SM" },
  { id: "md", label: "MD" },
  { id: "lg", label: "LG" },
  { id: "xl", label: "XL" },
] as const;

export const SCALES = [
  { id: "none", label: "None" },
  { id: "sm", label: "XS" },
  { id: "lg", label: "LG" },
] as const;

/** Each font's CSS variable comes from next/font (lib/app-fonts.ts). */
export const FONTS = [
  { id: "inter", label: "Inter" },
  { id: "roboto", label: "Roboto" },
  { id: "geist", label: "Geist" },
  { id: "poppins", label: "Poppins" },
  { id: "montserrat", label: "Montserrat" },
  { id: "pt-sans", label: "PT Sans" },
  { id: "overpass-mono", label: "Overpass Mono" },
] as const;

/** Headings and figures; Default keeps the Prepwon serif. */
export const DISPLAY_FONTS = [
  { id: "geist", label: "Geist" },
  { id: "montserrat", label: "Montserrat" },
  { id: "poppins", label: "Poppins" },
  { id: "plus-jakarta-sans", label: "Plus Jakarta Sans" },
  { id: "outfit", label: "Outfit" },
  { id: "kumbh-sans", label: "Kumbh Sans" },
  { id: "hedvig-letters-serif", label: "Hedvig Letters Serif" },
] as const;

export const LAYOUTS = [
  { id: "full", label: "Full" },
  { id: "centered", label: "Centered" },
] as const;

export const SIDEBAR_VARIANTS = [
  { id: "inset", label: "Inset" },
  { id: "sidebar", label: "Sidebar" },
  { id: "floating", label: "Floating" },
] as const;

export const SIDEBAR_COLLAPSIBLES = [
  { id: "icon", label: "Icon" },
  { id: "offcanvas", label: "Offcanvas" },
] as const;

type Id<T extends readonly { id: string }[]> = T[number]["id"];

export interface Appearance {
  preset: Id<typeof PRESETS>;
  mode: Id<typeof MODES>;
  color: "default" | Id<typeof COLORS>;
  chart: "default" | Id<typeof COLORS>;
  radius: "default" | Id<typeof RADII>;
  scale: Id<typeof SCALES>;
  font: "default" | Id<typeof FONTS>;
  displayFont: "default" | Id<typeof DISPLAY_FONTS>;
  layout: Id<typeof LAYOUTS>;
  sidebarVariant: Id<typeof SIDEBAR_VARIANTS>;
  sidebarCollapsible: Id<typeof SIDEBAR_COLLAPSIBLES>;
}

export const DEFAULT_APPEARANCE: Appearance = {
  preset: "default",
  mode: "dark",
  color: "default",
  chart: "default",
  radius: "default",
  scale: "none",
  font: "default",
  displayFont: "default",
  layout: "full",
  sidebarVariant: "inset",
  sidebarCollapsible: "icon",
};

const ids = (list: readonly { id: string }[], withDefault = false) => [...(withDefault ? ["default"] : []), ...list.map((o) => o.id)];

/** Everything `lookOf` needs, as plain data, so it can be written into the pre-paint script. */
export const LOOK_DATA = {
  defaults: DEFAULT_APPEARANCE as unknown as Record<string, string>,
  options: {
    preset: ids(PRESETS),
    mode: ids(MODES),
    color: ids(COLORS, true),
    chart: ids(COLORS, true),
    radius: ids(RADII, true),
    scale: ids(SCALES),
    font: ids(FONTS, true),
    displayFont: ids(DISPLAY_FONTS, true),
    layout: ids(LAYOUTS),
    sidebarVariant: ids(SIDEBAR_VARIANTS),
    sidebarCollapsible: ids(SIDEBAR_COLLAPSIBLES),
  } as Record<string, string[]>,
  palettes: Object.fromEntries(PRESETS.map((p) => [p.id, { dark: p.dark, light: p.light }])) as Record<
    string,
    Record<string, Record<string, string>>
  >,
  shades: Object.fromEntries(COLORS.map((c) => [c.id, [...c.shades]])) as Record<string, string[]>,
  /** The first version saved other names: theme (night, paper, ...), accent, size, sidebar, collapse. */
  oldThemes: {
    night: ["default", "dark"],
    paper: ["default", "light"],
    slate: ["slate", "dark"],
    mist: ["slate", "light"],
    forest: ["forest", "dark"],
    sand: ["sand", "light"],
  } as Record<string, string[]>,
};
type LookData = typeof LOOK_DATA;

export interface Look {
  appearance: Appearance;
  /** data-pw-* attributes for <html>; null means take it off. */
  attributes: Record<string, string | null>;
  /** CSS variables for <html>: the preset's palette, then the theme and chart colours. */
  vars: Record<string, string>;
}

/**
 * The saved value (JSON, plain or URI-encoded) to the whole look. Self-contained
 * on purpose: its source is written into the pre-paint script (APPEARANCE_SCRIPT).
 */
export function lookOf(raw: string | null | undefined, data: LookData): Look {
  let saved: Record<string, unknown> = {};
  try {
    let parsed: unknown = {};
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = JSON.parse(decodeURIComponent(raw));
      }
    }
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) saved = parsed as Record<string, unknown>;
  } catch {
    // keep the defaults
  }
  const old = typeof saved.theme === "string" ? data.oldThemes[saved.theme] : undefined;
  // Object.assign, not spread syntax, so the compiled script needs no helper.
  const given: Record<string, unknown> = Object.assign({}, saved, {
    preset: saved.preset ?? old?.[0],
    mode: saved.mode ?? old?.[1],
    color: saved.color ?? saved.accent,
    scale: saved.scale ?? (saved.size === "xs" ? "sm" : saved.size),
    sidebarVariant: saved.sidebarVariant ?? saved.sidebar,
    sidebarCollapsible: saved.sidebarCollapsible ?? saved.collapse,
  });
  const a: Record<string, string> = {};
  for (const key in data.defaults) {
    const value = given[key];
    const allowed = data.options[key] ?? [];
    a[key] = typeof value === "string" && allowed.indexOf(value) > -1 ? value : (data.defaults[key] as string);
  }
  const attributes: Record<string, string | null> = { "data-pw-preset": a.preset as string, "data-pw-mode": a.mode as string };
  const named: Record<string, string> = {
    color: "data-pw-color",
    chart: "data-pw-chart",
    radius: "data-pw-radius",
    scale: "data-pw-scale",
    font: "data-pw-font",
    displayFont: "data-pw-display-font",
    layout: "data-pw-layout",
  };
  for (const key in named) attributes[named[key] as string] = a[key] === data.defaults[key] ? null : (a[key] as string);

  const vars: Record<string, string> = {};
  const palette = (data.palettes[a.preset as string] as Record<string, Record<string, string>>)[a.mode as string] as Record<
    string,
    string
  >;
  for (const token in palette) vars[`--pw-${token}`] = palette[token] as string;
  const color = data.shades[a.color as string];
  if (color) {
    vars["--pw-accent"] = color[0] as string;
    vars["--pw-on-accent"] = "#ffffff";
    vars["--pw-hl"] = `color-mix(in oklab, ${color[0]} 15%, transparent)`;
    vars["--pw-bar"] = color[0] as string;
  }
  const chart = data.shades[a.chart as string];
  if (chart) for (let i = 0; i < 5; i++) vars[`--chart-${i + 1}`] = chart[i] as string;
  return { appearance: a as unknown as Appearance, attributes, vars };
}

export const COOKIE = "pw_appearance";
/** Where the first version kept the look; read once and moved to the cookie. */
export const OLD_STORAGE_KEY = "prepwon.appearance";

export function parseAppearance(raw: string | null | undefined): Appearance {
  return lookOf(raw, LOOK_DATA).appearance;
}

export function look(a: Appearance): Look {
  return lookOf(JSON.stringify(a), LOOK_DATA);
}

export function serializeAppearance(a: Appearance): string {
  return encodeURIComponent(JSON.stringify(a));
}

/** Every attribute and CSS variable a look can set, so leaving /app can take them all off. */
export const LOOK_ATTRIBUTES = Object.keys(look(DEFAULT_APPEARANCE).attributes);
export const LOOK_VARS = [...TOKENS.map((t) => `--pw-${t}`), "--chart-1", "--chart-2", "--chart-3", "--chart-4", "--chart-5"];

const pick = <T,>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)] as T;

/**
 * A random look, the way the dashboard kit's Random does it: default preset, a
 * theme colour, chart colours from it or a near neighbour on the colour wheel,
 * and random fonts, radius, scale, layout and sidebar variant. Light or dark stays.
 */
export function randomAppearance(current: Appearance, random: () => number = Math.random): Appearance {
  const colorIndex = Math.floor(random() * COLORS.length);
  const chartIndex = (colorIndex + pick([-2, -1, 0, 0, 1, 2], random) + COLORS.length) % COLORS.length;
  return {
    ...current,
    preset: "default",
    color: (COLORS[colorIndex] as (typeof COLORS)[number]).id,
    chart: (COLORS[chartIndex] as (typeof COLORS)[number]).id,
    font: pick(FONTS, random).id,
    displayFont: pick(DISPLAY_FONTS, random).id,
    radius: pick(RADII, random).id,
    scale: pick(SCALES, random).id,
    layout: pick(LAYOUTS, random).id,
    sidebarVariant: pick(SIDEBAR_VARIANTS, random).id,
  };
}

/** Random's sidebar collapse: leave it open, or collapse it one of the two ways. */
export function randomCollapse(random: () => number = Math.random): "expanded" | Appearance["sidebarCollapsible"] {
  return pick(["expanded", "icon", "offcanvas"] as const, random);
}

/** Runs before the first paint: the same `lookOf`, then the attributes and variables on <html>. */
export const APPEARANCE_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|;\\s*)${COOKIE}=([^;]*)/);var r=m?m[1]:localStorage.getItem(${JSON.stringify(OLD_STORAGE_KEY)});var l=(${lookOf.toString()})(r,${JSON.stringify(LOOK_DATA)});var d=document.documentElement;for(var k in l.attributes){if(l.attributes[k]!==null)d.setAttribute(k,l.attributes[k])}for(var v in l.vars)d.style.setProperty(v,l.vars[v])}catch(e){}})()`;
