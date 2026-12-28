/**
 * The web search, apart from the other sources so that a script run by plain
 * Node can use it: Node can't load the CRM code the link checks need.
 */
import { firecrawlClient, withFirecrawlRetry } from '../firecrawl-client.ts';
import type { Page, SearchOptions } from './sources.ts';

interface WebItem {
  url?: string;
  title?: string;
  markdown?: string;
  metadata?: { url?: string; sourceURL?: string; title?: string };
}

/** `Sources.search` on the Firecrawl API: each result with its page read. */
export async function webSearch(query: string, { location, includeDomains, limit, fresh }: SearchOptions): Promise<Page[]> {
  const res = await withFirecrawlRetry(
    () =>
      firecrawlClient().search(query, {
        limit,
        ...(location && { location }),
        ...(includeDomains?.length && { includeDomains }),
        scrapeOptions: { formats: ['markdown'], ...(fresh && { maxAge: 0 }) },
      }),
    { label: `search "${query}"` },
  );
  return ((res.web ?? []) as WebItem[])
    .map((i) => ({ url: i.url || i.metadata?.url || i.metadata?.sourceURL || '', title: i.title || i.metadata?.title || '', markdown: i.markdown ?? '' }))
    .filter((p) => p.url && p.markdown);
}
