import { type PageLook, pageColors } from "@prepwon/domain";
import type { CSSProperties } from "react";

/** The agency's colours as the prospect page's CSS variables. Nothing set leaves the ones in globals.css. */
export function lookStyle(look: Pick<PageLook, "brand" | "hot"> | null | undefined): CSSProperties | undefined {
  if (!look) return undefined;
  const c = pageColors(look);
  return {
    "--brand": c.brand,
    "--brand-ink": c.brandInk,
    "--brand-soft": c.brandSoft,
    "--brand-text": c.brandText,
    "--hot-base": c.hot,
    "--hot-ink": c.hotInk,
    "--hot-on-brand": c.hotOnBrand,
    "--tint": c.tint,
  } as CSSProperties;
}

/** What a website showed of the agency's look, before the owner saves any of it. */
export interface SiteLook {
  logo: string | null;
  brand: string | null;
  hot: string | null;
}

/** Whether a logo needs a dark plate behind it: see-through, and light where it is not. */
export function lightLogo(pixels: Uint8ClampedArray): boolean {
  let clear = 0;
  let solid = 0;
  let light = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3]! < 128) clear++;
    else {
      solid++;
      light += (0.2126 * pixels[i]! + 0.7152 * pixels[i + 1]! + 0.0722 * pixels[i + 2]!) / 255;
    }
  }
  return solid > 0 && clear > (clear + solid) * 0.05 && light / solid > 0.7;
}
