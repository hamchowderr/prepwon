/** Links shared by the header and footer of every marketing page. */
export type SiteLink = { href: string; label: string; external?: boolean };

export const MAIN_NAV: SiteLink[] = [
  { href: "/product", label: "Product" },
  { href: "/who-its-for", label: "Who It's For" },
  { href: "/integrations", label: "Integrations" },
  { href: "/pricing", label: "Pricing" },
];

export const SIGN_IN_HREF = "/sign-in";
export const START_HREF = "/start";
/** No contact page exists yet; every "talk to us" link points here so it can be wired in one place. */
export const CONTACT_HREF = "#contact";

export const FOOTER_COLUMNS: { title: string; links: SiteLink[] }[] = [
  {
    title: "Product",
    links: [
      { href: "/product", label: "How It Works" },
      { href: "/integrations", label: "Integrations" },
      { href: "/pricing", label: "Pricing" },
      { href: START_HREF, label: "Start Free" },
    ],
  },
  {
    title: "Who It's For",
    links: [
      { href: "/who-its-for#agencies", label: "Agencies and Consultants" },
      { href: "/who-its-for#founders", label: "Founder-Led Businesses" },
      { href: "/who-its-for#teams", label: "Small Sales Teams" },
      { href: "/who-its-for#advisors", label: "Advisors and Chambers" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "https://otakusolutions.io", label: "Otaku Solutions", external: true },
      { href: "#privacy", label: "Privacy" },
      { href: "#terms", label: "Terms" },
      { href: CONTACT_HREF, label: "Contact" },
    ],
  },
];

/** True when `href` is the page at `pathname` (ignores any #fragment). */
export function isCurrent(href: string, pathname: string): boolean {
  const path = href.split("#")[0] ?? href;
  return path === pathname;
}
