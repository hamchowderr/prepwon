/**
 * How the app looks for this person: theme, accent colour and text size,
 * kept in localStorage and applied as data attributes on <html>.
 */
export const THEMES = [
  { id: "night", label: "Night" },
  { id: "paper", label: "Paper" },
] as const;
export const ACCENTS = [
  { id: "default", label: "Theme default", swatch: "" },
  { id: "peach", label: "Peach", swatch: "#f2b89a" },
  { id: "navy", label: "Navy", swatch: "#3b426d" },
  { id: "green", label: "Green", swatch: "#2f6b45" },
  { id: "rust", label: "Rust", swatch: "#b64a1d" },
] as const;
export const SIZES = [
  { id: "xs", label: "XS" },
  { id: "default", label: "Default" },
  { id: "lg", label: "LG" },
] as const;

export type Theme = (typeof THEMES)[number]["id"];
export type Accent = (typeof ACCENTS)[number]["id"];
export type TextSize = (typeof SIZES)[number]["id"];

export interface Appearance {
  theme: Theme;
  accent: Accent;
  size: TextSize;
}

export const DEFAULT_APPEARANCE: Appearance = { theme: "night", accent: "default", size: "default" };
export const STORAGE_KEY = "prepwon.appearance";

const pick = <T extends string>(options: readonly { id: T }[], value: unknown, fallback: T): T =>
  options.some((o) => o.id === value) ? (value as T) : fallback;

/** Reads a stored value; anything unknown or broken falls back to the default. */
export function parseAppearance(raw: string | null | undefined): Appearance {
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) data = parsed as Record<string, unknown>;
  } catch {
    // keep the defaults
  }
  return {
    theme: pick(THEMES, data.theme, DEFAULT_APPEARANCE.theme),
    accent: pick(ACCENTS, data.accent, DEFAULT_APPEARANCE.accent),
    size: pick(SIZES, data.size, DEFAULT_APPEARANCE.size),
  };
}

/** The <html> attributes for an appearance. Defaults are left off so the CSS defaults apply. */
export function appearanceAttributes(a: Appearance): Record<string, string | null> {
  return {
    "data-pw-theme": a.theme,
    "data-pw-accent": a.accent === "default" ? null : a.accent,
    "data-pw-size": a.size === "default" ? null : a.size,
  };
}

/**
 * The same as `parseAppearance` + `appearanceAttributes`, as a script that
 * runs before the first paint so a stored theme does not flash.
 */
export const APPEARANCE_SCRIPT = `(function(){try{var a=JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEY)})||"{}");var d=document.documentElement;d.setAttribute("data-pw-theme",a.theme==="paper"?"paper":"night");if(["peach","navy","green","rust"].indexOf(a.accent)>-1)d.setAttribute("data-pw-accent",a.accent);if(a.size==="xs"||a.size==="lg")d.setAttribute("data-pw-size",a.size)}catch(e){}})()`;
