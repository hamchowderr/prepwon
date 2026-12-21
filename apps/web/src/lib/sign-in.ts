/** The website's start forms open /sign-in with ?website= and ?email=. */

/** Trim, drop the scheme and trailing slash, lower-case the host: "https://Acme.com/" -> "acme.com". */
export function normalizeWebsite(input: string): string {
  let site = input.trim();
  site = site.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  site = site.replace(/\/+$/, "");
  const slash = site.indexOf("/");
  const host = slash === -1 ? site : site.slice(0, slash);
  const rest = slash === -1 ? "" : site.slice(slash);
  return host.toLowerCase() + rest;
}

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}
