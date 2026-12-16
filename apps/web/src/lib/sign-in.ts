/**
 * The /start form sends people to the sign-in page with what they typed,
 * so the sign-in page can send the code and remember their company website.
 */
export type StartFields = { email: string; website: string };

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

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i;

export type StartErrors = Partial<Record<keyof StartFields, string>>;

/** Messages say what is wrong and how to fix it. Empty object means valid. */
export function validateStart(fields: StartFields): StartErrors {
  const errors: StartErrors = {};
  const website = normalizeWebsite(fields.website);
  const email = normalizeEmail(fields.email);
  if (!website) errors.website = "Enter your company's website, like yourcompany.com.";
  else if (!HOST.test(website)) errors.website = "That doesn't look like a website. Try yourcompany.com.";
  if (!email) errors.email = "Enter your work email so we can send the code.";
  else if (!EMAIL.test(email)) errors.email = "That doesn't look like an email. Try you@yourcompany.com.";
  return errors;
}

/** /sign-in?email=..&website=.. with both values normalized and URL-encoded. */
export function signInHref(fields: StartFields): string {
  const params = new URLSearchParams({
    email: normalizeEmail(fields.email),
    website: normalizeWebsite(fields.website),
  });
  return `/sign-in?${params.toString()}`;
}
