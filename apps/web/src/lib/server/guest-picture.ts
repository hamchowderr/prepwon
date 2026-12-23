import { createHash } from "node:crypto";
import { isPersonalEmail, normalizeSite } from "@prepwon/domain";

type Env = Record<string, string | undefined>;

const MAX_BYTES = 200_000;
const TYPES = /^image\/(png|jpeg|gif|webp|x-icon|vnd\.microsoft\.icon)\b/;

/** The guest's business domain: from their website, else from a work email. */
export function guestDomain(guest: { email: string; website: string }): string | null {
  const site = normalizeSite(guest.website);
  if (site) return new URL(site).hostname.replace(/^www\./, "");
  const domain = guest.email.split("@")[1]?.toLowerCase();
  return domain && !isPersonalEmail(guest.email) ? domain : null;
}

/**
 * A guest's picture: the one they put on Gravatar, else their business's site
 * icon, else null (the card shows initials). Calendars don't share guests'
 * pictures. Fetched here, so the rep's browser never contacts either service,
 * and Gravatar gets only a hash of the email.
 */
export async function guestPicture(
  guest: { email: string; website: string },
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<{ type: string; bytes: ArrayBuffer } | null> {
  const email = guest.email.trim().toLowerCase();
  const domain = guestDomain(guest);
  const urls = [
    email && `${env.GRAVATAR_URL ?? "https://gravatar.com"}/avatar/${createHash("sha256").update(email).digest("hex")}?s=160&d=404`,
    domain && `${env.SITE_ICON_URL ?? "https://www.google.com/s2"}/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
  ];
  for (const url of urls) {
    if (!url) continue;
    try {
      const res = await fetcher(url, { signal: AbortSignal.timeout(4_000), cache: "no-store" });
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || !TYPES.test(type)) continue;
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength <= MAX_BYTES) return { type, bytes };
    } catch {
      // The next source, or initials.
    }
  }
  return null;
}
