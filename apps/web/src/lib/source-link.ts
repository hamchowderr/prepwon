/** The site a link goes to, without "www.". */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** A quote as the page shows it: the research reads pages as markdown, so link addresses and emphasis marks come off. */
export const plain = (quote: string) =>
  quote
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#|“”]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** A dash separates the parts of a text fragment, so it is escaped too. */
const encode = (words: string[]) => encodeURIComponent(words.join(" ")).replace(/-/g, "%2D");

/**
 * The link to where something was read. With a quote, browsers that support text fragments open the page at those
 * words and highlight them; when the words are not found, the page opens at its top. Null when there is no web page.
 */
export function sourceHref(source: string | null | undefined, quote?: string | null): string | null {
  if (!source || !/^https?:\/\//i.test(source)) return null;
  const words = plain(quote ?? "").split(" ").filter(Boolean);
  if (words.length === 0 || source.includes(":~:")) return source;
  // A long quote can run over several elements, which only a "first words, last words" range matches.
  const text = words.length <= 8 ? encode(words) : `${encode(words.slice(0, 4))},${encode(words.slice(-4))}`;
  return `${source}${source.includes("#") ? "" : "#"}:~:text=${text}`;
}

/** A website as someone typed it ("ridge.example") as a link, or null when it is not one. */
export function websiteHref(website: string): string | null {
  const url = /^https?:\/\//i.test(website) ? website : `https://${website}`;
  return URL.canParse(url) && new URL(url).hostname.includes(".") ? url : null;
}
