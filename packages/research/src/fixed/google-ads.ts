/**
 * The Google Ads step: how many ads point to the business's site, where they
 * show and since when, from the Google Ads Transparency Center through
 * Firecrawl. Plain code, no model. The Transparency Center shows no landing
 * page url and no Local Service Ads, so both stay questions for the call.
 */
import type { Doc } from './gather.ts';
import type { Measured } from './site-check.ts';
import type { Sources } from './sources.ts';

const PROVIDER = 'adstransparency-google-com';

/** Platforms counted one by one, as the Transparency Center names them. */
export const AD_PLATFORMS = [
  ['SEARCH', 'Search'],
  ['MAPS', 'Maps'],
  ['YOUTUBE', 'YouTube'],
] as const;

export const ADS_ASK = 'Where do your ads send people, and do Local Service Ads bring you good leads?';

interface Ad {
  advertiser_id?: string;
  advertiser_name?: string;
  first_shown_at?: string | null;
  last_shown_at?: string | null;
  format?: string | null;
}

interface AdList {
  ads?: Ad[];
  continuation?: string | null;
  count?: number;
  total_low?: number | null;
  total_high?: number | null;
}

/** How many ads a list stands for: exact when it fits on one page, else Google's range. */
export function adCount(list: AdList): { low: number; high: number } {
  const n = list.ads?.length ?? 0;
  if (!list.continuation) return { low: n, high: n };
  const low = Math.max(list.total_low ?? n, n);
  return { low, high: Math.max(list.total_high ?? low, low) };
}

const fmt = (n: number) => n.toLocaleString('en-US');

export const countText = ({ low, high }: { low: number; high: number }) =>
  low === high ? `${fmt(low)} ad${low === 1 ? '' : 's'}` : `about ${fmt(low)} to ${fmt(high)} ads`;

const day = (t?: string | null) => (t ? t.slice(0, 10) : null);

/** The ads' lines: count, platforms, dates, advertisers, and what the data cannot show. */
export function adsLines(target: string, list: AdList, platforms: { name: string; count: { low: number; high: number } }[]): string[] {
  const ads = list.ads ?? [];
  const firsts = ads.map((a) => day(a.first_shown_at)).filter((d): d is string => !!d).sort();
  const lasts = ads.map((a) => day(a.last_shown_at)).filter((d): d is string => !!d).sort();
  const shown = platforms.filter((p) => p.count.high > 0);
  const advertisers = [...new Set(ads.map((a) => a.advertiser_name).filter((n): n is string => !!n))];
  return [
    `${countText(adCount(list)).replace(/^a/, 'A')} on Google point to ${target} (Google Ads Transparency Center, United States)`,
    shown.length ? `Shown on: ${shown.map((p) => `${p.name} (${countText(p.count)})`).join(', ')}` : `Shown on: none of ${AD_PLATFORMS.map(([, n]) => n).join(', ')}`,
    firsts.length && lasts.length ? `The ads listed were first shown on ${firsts[0]} and last shown on ${lasts.at(-1)}` : null,
    advertisers.length ? `Advertiser: ${advertisers.slice(0, 3).join(', ')}` : null,
    `Not in this data: where the ads send people, and Local Service Ads`,
  ].filter((l): l is string => !!l);
}

export const adsPageUrl = (domain: string) => `https://adstransparency.google.com/?region=US&domain=${encodeURIComponent(domain)}`;
export const advertiserPageUrl = (id: string) => `https://adstransparency.google.com/advertiser/${id}?region=US`;

export interface AdsResult {
  docs: Doc[];
  measured: Measured[];
  checked: string[];
}

/**
 * Lists the ads that point to `domain`; when none do, the ads of the advertiser
 * whose name matches the business (`named`). Then counts them per platform.
 * Never throws: a failed call is noted in `checked`.
 */
export async function googleAds(domain: string, name: string, sources: Sources, named: (advertiserName: string) => boolean): Promise<AdsResult> {
  const checked: string[] = [];
  const call = async (capability: string, options: Record<string, unknown>) => {
    try {
      return await sources.run(PROVIDER, capability, options);
    } catch (error) {
      console.warn(`[REPORT] Google ads ${capability} failed for ${domain}: ${(error as Error).message}`);
      return undefined;
    }
  };

  let filter: Record<string, string> = { domain };
  let target = domain;
  let url = adsPageUrl(domain);
  let list = (await call('ad-transparency/list_ads', { ...filter, region: 'US', limit: 40 })) as AdList | null | undefined;
  if (list === undefined) return { docs: [], measured: [], checked: ['Google ads: could not be checked this time'] };

  if (!list?.ads?.length) {
    const found = (await call('ad-transparency/search_advertisers', { query: name, region: 'US' })) as { advertisers?: Record<string, unknown>[] } | null | undefined;
    const advertiser = (found?.advertisers ?? []).find((a) => named(String(a.name ?? a.advertiser_name ?? '')));
    const id = advertiser && String(advertiser.advertiser_id ?? advertiser.id ?? '');
    if (id && /^AR\d{20}$/.test(id)) {
      filter = { advertiser_id: id };
      target = `the ${String(advertiser.name ?? advertiser.advertiser_name)} advertiser account`;
      url = advertiserPageUrl(id);
      list = ((await call('ad-transparency/list_ads', { ...filter, region: 'US', limit: 40 })) as AdList | null | undefined) ?? null;
    }
  }
  if (!list?.ads?.length) return { docs: [], measured: [], checked: ['Google ads: none found'] };

  const platforms = await Promise.all(
    AD_PLATFORMS.map(async ([code, label]) => {
      const one = (await call('ad-transparency/list_ads', { ...filter, region: 'US', limit: 1, platforms: [code] })) as AdList | null | undefined;
      // A one-item page with more behind it carries Google's total range.
      const count = one?.ads?.length ? adCount(one) : { low: 0, high: 0 };
      return { name: label, count, failed: one === undefined };
    }),
  );
  if (platforms.some((p) => p.failed)) checked.push('Google ads platforms: some could not be checked this time');
  const lines = adsLines(target, list, platforms.filter((p) => !p.failed));
  const text = lines.join('\n');
  return {
    docs: [{ kind: 'ads', url, title: 'Google ads', text }],
    measured: [{ field: 'google_ads', value: lines, url, quote: lines[0]! }],
    checked,
  };
}
