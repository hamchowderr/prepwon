/** The website (repo hamchowderr/prepwon-site). The sign-in page keeps its header and footer. */
export const SITE_URL = "https://prepwon.com";

/** Links shared by the header and footer. */
export type SiteLink = { href: string; label: string; external?: boolean };

export const MAIN_NAV: SiteLink[] = [
  { href: `${SITE_URL}/product`, label: "Product" },
  { href: `${SITE_URL}/who-its-for`, label: "Who It's For" },
  { href: `${SITE_URL}/integrations`, label: "Integrations" },
];

export const SIGN_IN_HREF = "/sign-in";
export const START_HREF = `${SITE_URL}/start`;
/** prepwon is made by Otaku Solutions; its privacy policy and terms cover the site. */
export const PRIVACY_HREF = "https://otakusolutions.io/privacy";
export const TERMS_HREF = "https://otakusolutions.io/terms";

export const FOOTER_COLUMNS: { title: string; links: SiteLink[] }[] = [
  {
    title: "Product",
    links: [
      { href: `${SITE_URL}/product`, label: "How It Works" },
      { href: `${SITE_URL}/integrations`, label: "Integrations" },
      { href: START_HREF, label: "Start Free" },
    ],
  },
  {
    title: "Who It's For",
    links: [
      { href: `${SITE_URL}/who-its-for#agencies`, label: "Automation Agencies" },
      { href: `${SITE_URL}/who-its-for#ai-automation`, label: "AI Automation Agencies" },
      { href: `${SITE_URL}/who-its-for#voice`, label: "Voice AI Agencies" },
      { href: `${SITE_URL}/who-its-for#solo`, label: "Solo Builders" },
      { href: `${SITE_URL}/who-its-for#teams`, label: "Agency Sales Teams" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: PRIVACY_HREF, label: "Privacy", external: true },
      { href: TERMS_HREF, label: "Terms", external: true },
    ],
  },
];
