import {
  Geist,
  Hedvig_Letters_Serif,
  Inter,
  Kumbh_Sans,
  Montserrat,
  Outfit,
  Overpass_Mono,
  PT_Sans,
  Plus_Jakarta_Sans,
  Poppins,
  Roboto,
} from "next/font/google";

/**
 * Fonts a person can pick in the app's Customize panel (lib/appearance.ts FONTS
 * and DISPLAY_FONTS). Not preloaded: a font downloads only once a page uses it.
 * next/font reads these calls at build time, so each one spells out its options.
 */
const inter = Inter({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-inter" });
const roboto = Roboto({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-roboto" });
const poppins = Poppins({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "500", "600", "700"], variable: "--font-poppins" });
const montserrat = Montserrat({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-montserrat" });
const ptSans = PT_Sans({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "700"], variable: "--font-pt-sans" });
const overpassMono = Overpass_Mono({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-overpass-mono" });
const geist = Geist({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-geist" });
const plusJakarta = Plus_Jakarta_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-plus-jakarta-sans" });
const outfit = Outfit({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-outfit" });
const kumbh = Kumbh_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-kumbh-sans" });
const hedvig = Hedvig_Letters_Serif({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-hedvig-letters-serif" });

export const appFontVariables = [inter, roboto, poppins, montserrat, ptSans, overpassMono, geist, plusJakarta, outfit, kumbh, hedvig]
  .map((f) => f.variable)
  .join(" ");
