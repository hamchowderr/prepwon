/** Links shared by the header and footer of every marketing page. */
export type SiteLink = { href: string; label: string; external?: boolean };

export const MAIN_NAV: SiteLink[] = [
  { href: "/product", label: "Product" },
  { href: "/who-its-for", label: "Who It's For" },
  { href: "/integrations", label: "Integrations" },
];

export const SIGN_IN_HREF = "/sign-in";
export const START_HREF = "/start";
/** prepwon is made by Otaku Solutions; its privacy policy and terms cover the site. */
export const PRIVACY_HREF = "https://otakusolutions.io/privacy";
export const TERMS_HREF = "https://otakusolutions.io/terms";

export const FOOTER_COLUMNS: { title: string; links: SiteLink[] }[] = [
  {
    title: "Product",
    links: [
      { href: "/product", label: "How It Works" },
      { href: "/integrations", label: "Integrations" },
      { href: START_HREF, label: "Start Free" },
    ],
  },
  {
    title: "Who It's For",
    links: [
      { href: "/who-its-for#agencies", label: "Automation Agencies" },
      { href: "/who-its-for#ai-automation", label: "AI Automation Agencies" },
      { href: "/who-its-for#voice", label: "Voice AI Agencies" },
      { href: "/who-its-for#solo", label: "Solo Builders" },
      { href: "/who-its-for#teams", label: "Agency Sales Teams" },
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

/** True when `href` is the page at `pathname` (ignores any #fragment). */
export function isCurrent(href: string, pathname: string): boolean {
  const path = href.split("#")[0] ?? href;
  return path === pathname;
}
