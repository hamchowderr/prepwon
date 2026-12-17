/**
 * Websites are saved as people type them, usually a bare host ("acme.com").
 * These read one as a full https address or as its host. A value with another
 * scheme, or that is not a web address, reads as undefined.
 */
export function siteUrl(site: string): string | undefined {
  const value = site.trim();
  if (!value) return undefined;
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(value);
  if (scheme && !/^https?$/i.test(scheme[1]!)) return undefined;
  try {
    const url = new URL(scheme ? value : `https://${value}`);
    if (!url.hostname.includes('.')) return undefined;
    url.protocol = 'https:';
    return url.href;
  } catch {
    return undefined;
  }
}

/** The host of a saved website, "www." dropped. */
export function siteHost(site: string): string | undefined {
  const url = siteUrl(site);
  return url ? new URL(url).hostname.replace(/^www\./, '') : undefined;
}
