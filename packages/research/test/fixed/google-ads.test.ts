/**
 * The Google Ads step, replayed from responses recorded through Firecrawl
 * (`test/fixtures/fixed/google-ads.json`, renamed to the example business).
 */
import { describe, expect, it, vi } from 'vitest';

import { adCount, adsLines, countText, googleAds } from '../../src/fixed/google-ads.ts';
import { sameName } from '../../src/fixed/gather.ts';
import type { Sources } from '../../src/fixed/sources.ts';
import recorded from '../fixtures/fixed/google-ads.json';

type Run = { capability: string; options: Record<string, unknown> };

function sources(answer: (r: Run) => unknown): Sources & { runs: Run[] } {
  const runs: Run[] = [];
  return {
    runs,
    map: async () => [],
    scrape: async () => null,
    search: async () => [],
    run: async (_provider, capability, options) => {
      const r = { capability, options };
      runs.push(r);
      return answer(r);
    },
  };
}

const platform = (r: Run) => (recorded.platform as Record<string, unknown>)[(r.options.platforms as string[])[0]!];
const adsLinesFirst = (list: Parameters<typeof adsLines>[1]) => adsLines('example-roofing.com', list, [])[0];
const named = (n: string) => sameName(n, 'Example Roofing');

describe('googleAds', () => {
  it('lists the ads that point to the site, where they show, and since when', async () => {
    const s = sources((r) => (r.options.platforms ? platform(r) : recorded.byDomain));
    const ads = await googleAds('example-roofing.com', 'Example Roofing', s, named);
    expect(s.runs.map((r) => r.options)).toEqual([
      { domain: 'example-roofing.com', region: 'US', limit: 40 },
      { domain: 'example-roofing.com', region: 'US', limit: 1, platforms: ['SEARCH'] },
      { domain: 'example-roofing.com', region: 'US', limit: 1, platforms: ['MAPS'] },
      { domain: 'example-roofing.com', region: 'US', limit: 1, platforms: ['YOUTUBE'] },
    ]);
    const lines = [
      '3 ads on Google point to example-roofing.com (Google Ads Transparency Center, United States)',
      'Shown on: Search (2 ads), Maps (1 ad)',
      'The ads listed were first shown on 2024-12-04 and last shown on 2026-12-17',
      'Advertiser: Example Roofing LLC',
      'Not in this data: where the ads send people, and Local Service Ads',
    ];
    expect(ads.measured).toEqual([{ field: 'google_ads', value: lines, url: 'https://adstransparency.google.com/?region=US&domain=example-roofing.com', quote: lines[0] }]);
    expect(ads.docs).toEqual([{ kind: 'ads', url: 'https://adstransparency.google.com/?region=US&domain=example-roofing.com', title: 'Google ads', text: lines.join('\n') }]);
    expect(ads.checked).toEqual([]);
  });

  it('falls back to the advertiser whose name matches when no ad points to the site', async () => {
    const s = sources((r) => {
      if (r.capability === 'ad-transparency/search_advertisers') return recorded.advertisers;
      if (r.options.domain) return { ads: [], continuation: null };
      return r.options.platforms ? platform(r) : recorded.byDomain;
    });
    const ads = await googleAds('example-roofing.com', 'Example Roofing', s, named);
    expect(s.runs[2]!.options).toEqual({ advertiser_id: 'AR11112222333344445555', region: 'US', limit: 40 });
    expect(ads.measured[0]!.url).toBe('https://adstransparency.google.com/advertiser/AR11112222333344445555?region=US');
    expect(ads.measured[0]!.quote).toBe('3 ads on Google point to the Example Roofing LLC advertiser account (Google Ads Transparency Center, United States)');
  });

  it('says none found, with no platform calls, when there are no ads', async () => {
    const s = sources((r) => (r.capability === 'ad-transparency/search_advertisers' ? { advertisers: [] } : { ads: [], continuation: null }));
    const ads = await googleAds('example-roofing.com', 'Example Roofing', s, named);
    expect(ads).toEqual({ docs: [], measured: [], checked: ['Google ads: none found'] });
    expect(s.runs.map((r) => r.capability)).toEqual(['ad-transparency/list_ads', 'ad-transparency/search_advertisers']);
  });

  it('notes a failed call instead of saying none', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = sources(() => {
      throw new Error('upstream 502');
    });
    expect((await googleAds('example-roofing.com', 'Example Roofing', s, named)).checked).toEqual(['Google ads: could not be checked this time']);
  });

  it('counts exactly on one page, and uses Google’s range past it', () => {
    expect(adCount(recorded.byDomain)).toEqual({ low: 3, high: 3 });
    expect(countText(adCount(recorded.manyByDomain))).toBe('about 6,000 to 7,000 ads');
    expect(countText({ low: 1, high: 1 })).toBe('1 ad');
    expect(adsLinesFirst(recorded.manyByDomain)).toBe('About 6,000 to 7,000 ads on Google point to example-roofing.com (Google Ads Transparency Center, United States)');
  });
});
