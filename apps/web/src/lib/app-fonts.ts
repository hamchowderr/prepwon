import { DM_Sans, Geist, IBM_Plex_Sans, Inter, Source_Serif_4 } from "next/font/google";

/**
 * Fonts a person can pick in the app's Customize panel (lib/appearance.ts FONTS).
 * Not preloaded: a font downloads only once a page uses it.
 */
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", preload: false });
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap", preload: false });
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans", display: "swap", preload: false });
const plex = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex",
  display: "swap",
  preload: false,
});
const sourceSerif = Source_Serif_4({ subsets: ["latin"], variable: "--font-source-serif", display: "swap", preload: false });

export const appFontVariables = [inter, geist, dmSans, plex, sourceSerif].map((f) => f.variable).join(" ");
