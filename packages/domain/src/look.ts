/**
 * How an agency's prospect page looks: its logo, two colours and who to ask.
 * The agency picks the two colours; every other colour on the page is worked
 * out from them here, so text stays readable whatever they pick.
 */

export interface PageLogo {
  /** The picture itself, as a data: address. */
  src: string;
  /** A light logo that needs a dark plate behind it. */
  onDark: boolean;
  /** Wide enough to hold the agency's name, so the name is not repeated beside it. */
  wide: boolean;
}

export interface PageLook {
  logo: PageLogo | null;
  /** The main colour, as #rrggbb. */
  brand: string;
  /** The highlight colour, as #rrggbb. */
  hot: string;
  contactName: string | null;
  contactEmail: string | null;
}

/** What a company with nothing set gets. */
export const DEFAULT_LOOK: PageLook = { logo: null, brand: '#0b5563', hot: '#ffb84d', contactName: null, contactEmail: null };

const WHITE = '#ffffff';
const BLACK = '#000000';
/** The page's own dark text. */
export const PAGE_INK = '#16211f';
/** The page's grey, used behind text. */
export const PAGE_GREY = '#eef1f0';
/** WCAG AA for text of any size. */
export const READABLE = 4.5;
/** Below this a colour cannot be told from the white around it. */
const SEEN = 1.3;

type Rgb = [number, number, number];

/** "#ABC", "#aabbcc" or "rgb(1, 2, 3)" as #rrggbb; null for anything else, see-through colours included. */
export function toHex(value: string | null | undefined): string | null {
  const v = value?.trim().toLowerCase() ?? '';
  const short = v.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/);
  if (short) return `#${short.slice(1).map((c) => c + c).join('')}`;
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  const rgb = v.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*(?:[,/]\s*(?:1|1\.0+|100%)\s*)?\)$/);
  const parts = rgb?.slice(1).map(Number);
  return parts?.every((n) => n <= 255) ? hex(parts as Rgb) : null;
}

const rgbOf = (color: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16)) as Rgb;
const hex = (rgb: Rgb) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;

/** `share` of `a` over `b`. */
export function mixColors(a: string, b: string, share: number): string {
  const [x, y] = [rgbOf(a), rgbOf(b)];
  return hex(x.map((n, i) => n * share + y[i]! * (1 - share)) as Rgb);
}

function luminance(color: string): number {
  const [r, g, b] = rgbOf(color).map((n) => {
    const c = n / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast between two #rrggbb colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** White, the page's dark text or black, whichever first reads on `color`. One of white and black always does. */
const inkOn = (color: string) => [WHITE, PAGE_INK].find((c) => contrast(c, color) >= READABLE) ?? BLACK;

/** `color`, darkened only as far as it takes to stand out by `ratio` on every one of `on`. */
function darkenUntil(color: string, on: string[], ratio: number): string {
  for (let keep = 1; keep > 0; keep -= 0.02) {
    const c = mixColors(color, BLACK, keep);
    if (on.every((b) => contrast(c, b) >= ratio)) return c;
  }
  return BLACK;
}

/** `color`, moved towards `to` only as far as it takes to read on `on`. */
function moveUntil(color: string, to: string, on: string): string {
  for (let keep = 1; keep > 0; keep -= 0.02) {
    const c = mixColors(color, to, keep);
    if (contrast(c, on) >= READABLE) return c;
  }
  return to;
}

export interface PageColors {
  brand: string;
  /** Text on the main colour. */
  brandInk: string;
  /** Quieter text on the main colour. */
  brandSoft: string;
  /** The main colour as text on white, the tint and the page's grey. */
  brandText: string;
  hot: string;
  /** Text on the highlight colour. */
  hotInk: string;
  /** The highlight as a number or line on the main colour. */
  hotOnBrand: string;
  /** The wash behind every other part of the page. */
  tint: string;
}

/** Every colour the page needs, from the two the agency picked. */
export function pageColors(look: Pick<PageLook, 'brand' | 'hot'>): PageColors {
  const brand = darkenUntil(look.brand, [WHITE], SEEN);
  const hot = darkenUntil(look.hot, [WHITE], SEEN);
  const tint = mixColors(brand, WHITE, 0.07);
  const brandInk = inkOn(brand);
  const soft = mixColors(brandInk, brand, 0.85);
  return {
    brand,
    brandInk,
    brandSoft: contrast(soft, brand) >= READABLE ? soft : brandInk,
    brandText: darkenUntil(brand, [WHITE, tint, PAGE_GREY], READABLE),
    hot,
    hotInk: contrast(PAGE_INK, hot) >= READABLE ? PAGE_INK : inkOn(hot),
    hotOnBrand: moveUntil(hot, brandInk, brand),
    tint,
  };
}
