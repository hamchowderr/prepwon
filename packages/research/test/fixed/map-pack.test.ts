/**
 * Map pack position per service, replayed from Maps answers in the shape
 * `firecrawl-maps businesses/search` returns (`test/fixtures/fixed/map-pack.json`:
 * 20 places a search, read off a live answer on 2026-12-28 and renamed).
 */
import { describe, expect, it, vi } from 'vitest';

import { mapPack, type Place } from '../../src/fixed/map-pack.ts';
import type { Sources } from '../../src/fixed/sources.ts';
import recorded from '../fixtures/fixed/map-pack.json';

const place: Place = { featureId: '0x8:0x9', placeId: 'ChIJours', latitude: 39.78, longitude: -89.65, location: 'Springfield, IL' };
const answers = recorded as Record<string, { results: Record<string, unknown>[] }>;

function sources(answer: (query: string) => unknown = (q) => answers[q]) {
  const runs: Record<string, unknown>[] = [];
  const s: Sources = {
    map: async () => [],
    scrape: async () => null,
    search: async () => [],
    run: async (provider, capability, options) => (runs.push({ call: `${provider} ${capability}`, ...options }), answer(String(options.query))),
  };
  return { runs, s };
}

describe('mapPack', () => {
  it('searches once a service from the business’s city and spot, and lists each position', async () => {
    const { runs, s } = sources();
    const r = await mapPack(place, ['Roof repair', 'Roof replacement', ' Roof repair ', 'Gutter installation'], s);
    expect(runs).toEqual(
      ['Roof repair', 'Roof replacement', 'Gutter installation'].map((x) => ({ call: 'firecrawl-maps businesses/search', query: `${x} Springfield, IL`, include_opening_hours: false, latitude: 39.78, longitude: -89.65 })),
    );
    expect(r).toEqual({
      checked: [],
      measured: {
        field: 'map_pack',
        url: 'https://maps.firecrawl.dev/search?q=Roof+repair+Springfield%2C+IL',
        quote: 'In the map pack (the top 3 on Maps) for 1 of 3 services in Springfield, IL. An estimate: Google changes the order by where the searcher stands',
        value: [
          'In the map pack (the top 3 on Maps) for 1 of 3 services in Springfield, IL. An estimate: Google changes the order by where the searcher stands',
          'Roof repair: position 3 (in the map pack)',
          'Roof replacement: position 4',
          'Gutter installation: not in the top 20',
        ],
      },
    });
  });

  it('matches on the place id when the feature id differs', async () => {
    const { s } = sources();
    expect((await mapPack({ ...place, featureId: '0xa:0xb' }, ['Roof repair'], s)).measured!.value[1]).toBe('Roof repair: position 3 (in the map pack)');
  });

  it('says a place may be lower when the search listed it for its name', async () => {
    const { s } = sources(() => ({ results: [{ feature_id: '0x8:0x9', name_match: 'close' }] }));
    expect((await mapPack(place, ['Roofing'], s)).measured!.value[1]).toBe('Roofing: position 1 (in the map pack; its name matches the search, so it may be lower)');
  });

  it('searches around the business alone when it hides its address', async () => {
    const { runs, s } = sources(() => ({ results: [] }));
    const r = await mapPack({ ...place, location: null }, ['Roof repair'], s);
    expect(runs[0]).toMatchObject({ query: 'Roof repair', latitude: 39.78 });
    expect(r.measured!.value).toEqual([
      'In the map pack (the top 3 on Maps) for 0 of 1 services. An estimate: Google changes the order by where the searcher stands',
      'Roof repair: not in the top 20',
    ]);
  });

  it('names a search that failed and never counts it as not shown', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { s } = sources((q) => {
      if (q.startsWith('Gutter')) throw new Error('502');
      return q.startsWith('Roof replacement') ? null : answers[q];
    });
    const value = (await mapPack(place, ['Roof repair', 'Roof replacement', 'Gutter installation'], s)).measured!.value;
    expect(value[0]).toContain('for 1 of 1 services');
    expect(value.slice(2)).toEqual(['Roof replacement: could not be checked this time', 'Gutter installation: could not be checked this time']);
    expect(await mapPack(place, ['Gutter installation'], s)).toEqual({ measured: null, checked: ['Map pack: could not be checked this time'] });
  });

  it('makes no call without a service, a listing or anywhere to search from', async () => {
    const { runs, s } = sources();
    expect((await mapPack(place, [' '], s)).checked).toEqual(['Map pack: no services found to check']);
    expect((await mapPack(undefined, ['Roof repair'], s)).checked).toEqual(['Map pack: no Maps listing was found for this business']);
    expect((await mapPack({ ...place, latitude: null, location: null }, ['Roof repair'], s)).checked).toEqual(['Map pack: the Maps listing shows no city to search from']);
    expect(runs).toEqual([]);
  });
});
