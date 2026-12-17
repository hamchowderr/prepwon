/**
 * The Firecrawl calls the fixed report research makes, behind one interface so
 * tests replay recorded responses instead of calling Firecrawl.
 */
import { firecrawlClient, withFirecrawlRetry } from '../tools/firecrawl-client.ts';

/** One page read in full. */
export interface Page {
  url: string;
  title: string;
  markdown: string;
}

export interface SearchOptions {
  /** Where the search is run from, such as "Springfield, IL". */
  location?: string;
  /** Only results from these sites. */
  includeDomains?: string[];
  limit: number;
}

export interface Sources {
  /** The site's links, home page first when the site lists it. */
  map(url: string): Promise<string[]>;
  /** The page as markdown, or null when it could not be read. */
  scrape(url: string): Promise<Page | null>;
  /** One Alexandria capability; its `data`, or null when the provider answered with an error. */
  run(provider: string, capability: string, options: Record<string, unknown>): Promise<unknown>;
  /** A web search with each result's page read. */
  search(query: string, options: SearchOptions): Promise<Page[]>;
}

const SCRAPE_TIMEOUT_MS = 30_000;

interface WebItem {
  url?: string;
  title?: string;
  markdown?: string;
  metadata?: { url?: string; sourceURL?: string; title?: string };
}

/** {@link Sources} on the Firecrawl API, with the engine's retry rules. */
export function firecrawlSources(): Sources {
  return {
    async map(url) {
      const res = await withFirecrawlRetry(() => firecrawlClient().map(url, { limit: 200 }), { label: `map ${url}` });
      return (res.links ?? []).map((l) => l.url);
    },
    async scrape(url) {
      try {
        const doc = await withFirecrawlRetry(() => firecrawlClient().scrape(url, { formats: ['markdown'], timeout: SCRAPE_TIMEOUT_MS }), { label: `scrape ${url}` });
        if (!doc.markdown) return null;
        return { url: doc.metadata?.sourceURL ?? doc.metadata?.url ?? url, title: String(doc.metadata?.title ?? ''), markdown: doc.markdown };
      } catch (error) {
        console.warn(`[REPORT] could not read ${url}: ${(error as Error).message}`);
        return null;
      }
    },
    async run(provider, capability, options) {
      const res = await withFirecrawlRetry(() => firecrawlClient().scrape({ alexandria: { provider, capability, options } }), {
        label: `${provider} ${capability}`,
      });
      const first = res.alexandria[0];
      return !first || first.error ? null : first.data;
    },
    async search(query, { location, includeDomains, limit }) {
      const res = await withFirecrawlRetry(
        () =>
          firecrawlClient().search(query, {
            limit,
            ...(location && { location }),
            ...(includeDomains?.length && { includeDomains }),
            scrapeOptions: { formats: ['markdown'] },
          }),
        { label: `search "${query}"` },
      );
      return ((res.web ?? []) as WebItem[])
        .map((i) => ({ url: i.url || i.metadata?.url || i.metadata?.sourceURL || '', title: i.title || i.metadata?.title || '', markdown: i.markdown ?? '' }))
        .filter((p) => p.url && p.markdown);
    },
  };
}
