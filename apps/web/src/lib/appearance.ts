/**
 * How the app looks for this person: colour theme, accent, corner radius,
 * scale, font, sidebar and content width. Saved in a cookie so the server
 * draws the sidebar the right way on the first paint; everything else is a
 * data attribute on <html>, set by a script before the first paint.
 */

type Swatch = { bg: string; surface: string; ink: string; line: string; accent: string };

export const THEMES = [
  { id: "night", label: "Night", mode: "dark", swatch: { bg: "#12131f", surface: "#1c1d30", ink: "#f2eee6", line: "#2c2d44", accent: "#f2b89a" } },
  { id: "slate", label: "Slate", mode: "dark", swatch: { bg: "#0f1419", surface: "#1b232c", ink: "#e8edf2", line: "#2a3541", accent: "#7cc4f2" } },
  { id: "forest", label: "Forest", mode: "dark", swatch: { bg: "#0f1712", surface: "#1a281f", ink: "#ecf2ea", line: "#2a3d30", accent: "#9fdcae" } },
  { id: "paper", label: "Paper", mode: "light", swatch: { bg: "#fbf6ee", surface: "#fffefa", ink: "#1e2033", line: "#e2dccf", accent: "#3b426d" } },
  { id: "mist", label: "Mist", mode: "light", swatch: { bg: "#f5f7fa", surface: "#ffffff", ink: "#18202b", line: "#dbe2ea", accent: "#2c5c9a" } },
  { id: "sand", label: "Sand", mode: "light", swatch: { bg: "#f6efe3", surface: "#fffaf2", ink: "#2a2118", line: "#e0d3bd", accent: "#a2471c" } },
] as const satisfies readonly { id: string; label: string; mode: "dark" | "light"; swatch: Swatch }[];

/** Accents from the Tailwind palette: shade 300 on dark themes, 700 on light ones (globals.css holds the same values). */
export const ACCENTS = [
  { id: "default", label: "Theme Default", dark: "", light: "" },
  { id: "red", label: "Red", dark: "#fca5a5", light: "#b91c1c" },
  { id: "orange", label: "Orange", dark: "#fdba74", light: "#c2410c" },
  { id: "amber", label: "Amber", dark: "#fcd34d", light: "#b45309" },
  { id: "green", label: "Green", dark: "#86efac", light: "#15803d" },
  { id: "teal", label: "Teal", dark: "#5eead4", light: "#0f766e" },
  { id: "sky", label: "Sky", dark: "#7dd3fc", light: "#0369a1" },
  { id: "blue", label: "Blue", dark: "#93c5fd", light: "#1d4ed8" },
  { id: "indigo", label: "Indigo", dark: "#a5b4fc", light: "#4338ca" },
  { id: "violet", label: "Violet", dark: "#c4b5fd", light: "#6d28d9" },
  { id: "pink", label: "Pink", dark: "#f9a8d4", light: "#be185d" },
  { id: "rose", label: "Rose", dark: "#fda4af", light: "#be123c" },
] as const;

export const RADII = [
  { id: "none", label: "None" },
  { id: "sm", label: "SM" },
  { id: "default", label: "MD" },
  { id: "lg", label: "LG" },
  { id: "xl", label: "XL" },
] as const;

export const SIZES = [
  { id: "xs", label: "XS" },
  { id: "default", label: "Default" },
  { id: "lg", label: "LG" },
] as const;

/** Each font's CSS variable comes from next/font in the root layout. */
export const FONTS = [
  { id: "default", label: "Manrope", family: "var(--font-manrope)" },
  { id: "inter", label: "Inter", family: "var(--font-inter)" },
  { id: "geist", label: "Geist", family: "var(--font-geist)" },
  { id: "dm-sans", label: "DM Sans", family: "var(--font-dm-sans)" },
  { id: "plex", label: "IBM Plex Sans", family: "var(--font-plex)" },
  { id: "serif", label: "Source Serif", family: "var(--font-source-serif)" },
] as const;

export const SIDEBARS = [
  { id: "inset", label: "Inset" },
  { id: "sidebar", label: "Docked" },
  { id: "floating", label: "Floating" },
] as const;

export const COLLAPSES = [
  { id: "icon", label: "To Icons" },
  { id: "offcanvas", label: "Hide Fully" },
] as const;

export const LAYOUTS = [
  { id: "full", label: "Full" },
  { id: "centered", label: "Centered" },
] as const;

type Id<T extends readonly { id: string }[]> = T[number]["id"];

export interface Appearance {
  theme: Id<typeof THEMES>;
  accent: Id<typeof ACCENTS>;
  radius: Id<typeof RADII>;
  size: Id<typeof SIZES>;
  font: Id<typeof FONTS>;
  sidebar: Id<typeof SIDEBARS>;
  collapse: Id<typeof COLLAPSES>;
  layout: Id<typeof LAYOUTS>;
}

export const DEFAULT_APPEARANCE: Appearance = {
  theme: "night",
  accent: "default",
  radius: "default",
  size: "default",
  font: "default",
  sidebar: "inset",
  collapse: "icon",
  layout: "full",
};

const OPTIONS: { [K in keyof Appearance]: readonly { id: string }[] } = {
  theme: THEMES,
  accent: ACCENTS,
  radius: RADII,
  size: SIZES,
  font: FONTS,
  sidebar: SIDEBARS,
  collapse: COLLAPSES,
  layout: LAYOUTS,
};

export const COOKIE = "pw_appearance";
/** Where earlier versions kept the appearance; read once and moved to the cookie. */
export const OLD_STORAGE_KEY = "prepwon.appearance";

function decode(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return JSON.parse(decodeURIComponent(raw));
  }
}

/** Reads a stored value (plain or URI-encoded JSON); anything unknown or broken falls back to the default. */
export function parseAppearance(raw: string | null | undefined): Appearance {
  let data: Record<string, unknown> = {};
  try {
    const parsed = raw ? decode(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) data = parsed as Record<string, unknown>;
  } catch {
    // keep the defaults
  }
  const out = { ...DEFAULT_APPEARANCE };
  for (const key of Object.keys(OPTIONS) as (keyof Appearance)[]) {
    if (OPTIONS[key].some((o) => o.id === data[key])) (out as Record<string, unknown>)[key] = data[key];
  }
  return out;
}

export function serializeAppearance(a: Appearance): string {
  return encodeURIComponent(JSON.stringify(a));
}

export function themeMode(theme: Appearance["theme"]): "dark" | "light" {
  return THEMES.find((t) => t.id === theme)?.mode ?? "dark";
}

/** Keys drawn with an <html> attribute; the sidebar ones are props on the sidebar instead. */
const ATTRIBUTE_KEYS = ["accent", "radius", "size", "font", "layout"] as const;

/** The <html> attributes for an appearance. Defaults are left off so the CSS defaults apply. */
export function appearanceAttributes(a: Appearance): Record<string, string | null> {
  const attrs: Record<string, string | null> = {
    "data-pw-theme": a.theme,
    "data-pw-mode": themeMode(a.theme),
  };
  for (const key of ATTRIBUTE_KEYS) attrs[`data-pw-${key}`] = a[key] === DEFAULT_APPEARANCE[key] ? null : a[key];
  return attrs;
}

/** A random look: theme, accent, corners, font and sidebar. Size, collapse and width stay as they are. */
export function randomAppearance(current: Appearance, random: () => number = Math.random): Appearance {
  const pick = <T extends { id: string }>(list: readonly T[]) => list[Math.floor(random() * list.length)]!.id;
  return {
    ...current,
    theme: pick(THEMES) as Appearance["theme"],
    accent: pick(ACCENTS) as Appearance["accent"],
    radius: pick(RADII) as Appearance["radius"],
    font: pick(FONTS) as Appearance["font"],
    sidebar: pick(SIDEBARS) as Appearance["sidebar"],
  };
}

const SCRIPT_SPEC = {
  ids: Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, OPTIONS[k].map((o) => o.id)])),
  defaults: Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, DEFAULT_APPEARANCE[k]])),
  themes: THEMES.map((t) => t.id),
  light: THEMES.filter((t) => t.mode === "light").map((t) => t.id),
};

/**
 * The same as `parseAppearance` + `appearanceAttributes`, as a script that
 * runs before the first paint so a saved look does not flash.
 */
export const APPEARANCE_SCRIPT = `(function(){try{var S=${JSON.stringify(SCRIPT_SPEC)},a={},m=document.cookie.match(/(?:^|;\\s*)${COOKIE}=([^;]*)/),r=m?m[1]:localStorage.getItem(${JSON.stringify(OLD_STORAGE_KEY)});if(r){try{a=JSON.parse(r)}catch(e){a=JSON.parse(decodeURIComponent(r))}}if(!a||typeof a!=="object")a={};var d=document.documentElement,t=S.themes.indexOf(a.theme)>-1?a.theme:"night";d.setAttribute("data-pw-theme",t);d.setAttribute("data-pw-mode",S.light.indexOf(t)>-1?"light":"dark");for(var k in S.ids){if(S.ids[k].indexOf(a[k])>-1&&a[k]!==S.defaults[k])d.setAttribute("data-pw-"+k,a[k])}}catch(e){}})()`;
