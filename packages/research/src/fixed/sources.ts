/**
 * The outside calls the fixed report research makes (Firecrawl, Google
 * PageSpeed Insights, and plain requests to the business's own links), behind
 * one interface so tests replay recorded responses instead.
 */
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';

import { isPublicAddress, publicLookup } from '@prepwon/crm';
import { pagespeedonline } from '@googleapis/pagespeedonline';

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
  /** Read each result's page again instead of using Firecrawl's stored copy, up to 2 days old. */
  fresh?: boolean;
}

/** A link opened once: its final status, or why there was none. */
export interface LinkResult {
  status: number | null;
  /** Set when there was no status: `dns` (no such address), `timeout`, or `failed`. */
  error?: 'dns' | 'timeout' | 'failed';
}

/** Google PageSpeed Insights' mobile lab test of one page. */
export interface PhoneSpeed {
  url: string;
  /** Performance score, 0 to 100. */
  score: number | null;
  /** Largest Contentful Paint, ms. */
  lcpMs: number | null;
  /** Total Blocking Time, ms. */
  tbtMs: number | null;
  /** Cumulative Layout Shift. */
  cls: number | null;
}

export interface Sources {
  /** The site's links, home page first when the site lists it. */
  map(url: string): Promise<string[]>;
  /** The page as markdown, or null when it could not be read. */
  scrape(url: string, options?: { fresh?: boolean }): Promise<Page | null>;
  /** One Alexandria capability; its `data`, or null when the provider answered with an error. */
  run(provider: string, capability: string, options: Record<string, unknown>): Promise<unknown>;
  /** A web search with each result's page read. */
  search(query: string, options: SearchOptions): Promise<Page[]>;
  /** Opens a link with HEAD (GET when HEAD is refused), following redirects. Never sends a form. */
  probe?(url: string): Promise<LinkResult>;
  /** The page's mobile speed from Google PageSpeed Insights, or null when it could not be tested. */
  phoneSpeed?(url: string): Promise<PhoneSpeed | null>;
}

const PROBE_TIMEOUT_MS = 10_000;
const PAGESPEED_TIMEOUT_MS = 90_000;

/** A browser's user agent: many small-business hosts refuse unknown clients outright. */
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const errorKind = (error: unknown): LinkResult['error'] => {
  const e = error as { name?: string; code?: string };
  if (e.name === 'TimeoutError' || e.name === 'AbortError') return 'timeout';
  if (['ENOTFOUND', 'EAI_AGAIN'].includes(e.code ?? '')) return 'dns';
  return 'failed';
};

const MAX_REDIRECTS = 10;

export interface ProbeOptions {
  timeoutMs?: number;
  /** Whether an address written as a number may be opened. Default: only one on the open internet. */
  allow?: (address: string) => boolean;
}

/**
 * {@link Sources.probe}: HEAD first, then GET when the server refuses HEAD (405
 * or 501). Only these two methods are ever sent. The links come from websites
 * people type in, so each one, and each redirect, must lead to the open
 * internet and never to this server's own network.
 */
export async function probeLink(url: string, { timeoutMs = PROBE_TIMEOUT_MS, allow = isPublicAddress }: ProbeOptions = {}): Promise<LinkResult> {
  const open = (method: 'HEAD' | 'GET', at: URL, signal: AbortSignal, hops = MAX_REDIRECTS): Promise<number> =>
    new Promise((resolve, reject) => {
      const host = at.hostname.replace(/^\[|\]$/g, '');
      if (!['http:', 'https:'].includes(at.protocol) || (isIP(host) && !allow(host))) return reject(new Error(`${host} is not a public address`));
      const send = at.protocol === 'https:' ? httpsRequest : httpRequest;
      const req = send(at, { method, lookup: publicLookup, headers: { 'user-agent': BROWSER_UA, accept: 'text/html,*/*' }, signal }, (res) => {
        const status = res.statusCode ?? 0;
        const to = res.headers.location;
        // Only the status matters: the page itself is not read.
        res.on('error', () => undefined).destroy();
        if (![301, 302, 303, 307, 308].includes(status) || !to) return resolve(status);
        if (hops === 0 || !URL.canParse(to, at)) return reject(new Error(`${host} redirects to nowhere`));
        open(method, new URL(to, at), signal, hops - 1).then(resolve, reject);
      });
      req.on('error', reject);
      req.end();
    });
  try {
    const at = new URL(url);
    let status = await open('HEAD', at, AbortSignal.timeout(timeoutMs));
    if (status === 405 || status === 501) status = await open('GET', at, AbortSignal.timeout(timeoutMs));
    return { status };
  } catch (error) {
    return { status: null, error: errorKind(error) };
  }
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * {@link Sources.phoneSpeed} on Google's PageSpeed Insights API client, with the
 * operator's `PAGESPEED_API_KEY`. Google gives keyless calls no daily quota
 * (429 "Queries per day" limit 0, checked 2026-12-17), so without a key this
 * returns null and makes no call.
 */
export async function pageSpeedMobile(
  url: string,
  { key = process.env.PAGESPEED_API_KEY?.trim(), fetchImplementation }: { key?: string; fetchImplementation?: typeof fetch } = {},
): Promise<PhoneSpeed | null> {
  if (!key) return null;
  const res = await pagespeedonline('v5').pagespeedapi.runpagespeed(
    { url, strategy: 'MOBILE', category: ['PERFORMANCE'], key },
    { timeout: PAGESPEED_TIMEOUT_MS, retry: false, ...(fetchImplementation && { fetchImplementation }) },
  );
  const lh = res.data.lighthouseResult;
  if (!lh) return null;
  const audit = (id: string) => num(lh.audits?.[id]?.numericValue);
  const score = num(lh.categories?.performance?.score);
  const cls = audit('cumulative-layout-shift');
  return {
    url: lh.finalUrl ?? url,
    score: score == null ? null : Math.round(score * 100),
    lcpMs: audit('largest-contentful-paint'),
    tbtMs: audit('total-blocking-time'),
    cls: cls == null ? null : Math.round(cls * 1000) / 1000,
  };
}

/** The same sources, reading every page again. A page that cannot be read again comes from the stored copy. */
export const freshSources = (sources: Sources): Sources => ({
  ...sources,
  scrape: async (url) => (await sources.scrape(url, { fresh: true })) ?? sources.scrape(url),
  search: (query, options) => sources.search(query, { ...options, fresh: true }),
});

const SCRAPE_TIMEOUT_MS = 30_000;

interface WebItem {
  url?: string;
  title?: string;
  markdown?: string;
  metadata?: { url?: string; sourceURL?: string; title?: string };
}

/** {@link Sources} on the Firecrawl API, with the engine's retry rules, plus link checks and PageSpeed. */
export function firecrawlSources(): Sources {
  return {
    probe: (url) => probeLink(url),
    async phoneSpeed(url) {
      try {
        return await pageSpeedMobile(url);
      } catch (error) {
        console.warn(`[REPORT] PageSpeed failed for ${url}: ${(error as Error).message}`);
        return null;
      }
    },
    async map(url) {
      const res = await withFirecrawlRetry(() => firecrawlClient().map(url, { limit: 200 }), { label: `map ${url}` });
      return (res.links ?? []).map((l) => l.url);
    },
    async scrape(url, { fresh } = {}) {
      try {
        const doc = await withFirecrawlRetry(() => firecrawlClient().scrape(url, { formats: ['markdown'], timeout: SCRAPE_TIMEOUT_MS, ...(fresh && { maxAge: 0 }) }), { label: `scrape ${url}` });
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
    async search(query, { location, includeDomains, limit, fresh }) {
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
    },
  };
}
