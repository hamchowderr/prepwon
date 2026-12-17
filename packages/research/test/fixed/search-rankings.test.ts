/**
 * Search rankings per service, replayed from a ranked-keywords answer in the
 * envelope DataForSEO returns through Firecrawl (`test/fixtures/fixed/ranked-keywords.json`,
 * recorded on a real domain and renamed, keywords trimmed to four).
 */
import { describe, expect, it, vi } from 'vitest';

import { bestFor, rankedKeywords, searchRankings } from '../../src/fixed/search-rankings.ts';
import type { Sources } from '../../src/fixed/sources.ts';
import recorded from '../fixtures/fixed/ranked-keywords.json';

function sources(answer: () => unknown): Sources & { runs: { provider: string; capability: string; options: unknown }[] } {
  const runs: { provider: string; capability: string; options: unknown }[] = [];
  return {
    runs,
    map: async () => [],
    scrape: async () => null,
    search: async () => [],
    run: async (provider, capability, options) => (runs.push({ provider, capability, options }), answer()),
  };
}

describe('searchRankings', () => {
  it('lists each service with its best position, or no ranking found', async () => {
    const s = sources(() => recorded);
    const r = await searchRankings('example-roofing.com', ['Roof repair', 'Roof replacement', 'Gutter installation', 'Emergency roofing'], s);
    expect(s.runs).toEqual([
      { provider: 'dataforseo', capability: 'domains/ranked-keywords', options: { target: 'example-roofing.com', location_code: 2840, language_code: 'en', item_types: ['organic'], order_by: ['ranked_serp_element.serp_item.etv,desc'], limit: 100 } },
    ]);
    expect(r.measured!.value).toEqual([
      '2 of 4 services rank on Google for example-roofing.com, from its 3 keywords with the most search visits in the United States',
      'Roof repair: position 3 for "roof repair springfield il" (https://www.example-roofing.com/roof-repair/)',
      // The only replacement keyword is a paid ad, not a ranking.
      'Roof replacement: no ranking found',
      'Gutter installation: no ranking found',
      'Emergency roofing: position 1 for "emergency roofer springfield" (https://www.example-roofing.com/emergency/)',
    ]);
    // The keywords are a doc with their source, and the fact's quote is in it.
    const doc = r.docs[0]!;
    expect(doc).toMatchObject({ kind: 'search', url: 'https://dataforseo.com/apis/dataforseo-labs-api' });
    expect(doc.text).toContain('"roof repair near me": position 8, https://www.example-roofing.com/, 9900 searches a month');
    expect(doc.text).toContain(r.measured!.quote);
  });

  it('makes no call when no service was found', async () => {
    const s = sources(() => recorded);
    expect(await searchRankings('example-roofing.com', [' '], s)).toEqual({ docs: [], measured: null, checked: ['Search rankings: no services found to check'] });
    expect(s.runs).toEqual([]);
  });

  it('says it could not check when the call fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = sources(() => {
      throw new Error('402');
    });
    expect((await searchRankings('example-roofing.com', ['Roof repair'], s)).checked).toEqual(['Search rankings: could not be checked this time']);
  });

  it('matches every word of a service, plurals and -ing forms included', () => {
    const k = rankedKeywords(recorded);
    expect(bestFor('Roofs repairs', k)?.position).toBe(3);
    expect(bestFor('Repair', k)?.position).toBe(3);
    expect(bestFor('Metal roofs', k)).toBeNull();
    expect(bestFor('and', k)).toBeNull();
  });
});
