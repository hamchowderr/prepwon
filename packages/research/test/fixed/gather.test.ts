/**
 * The fixed report research steps, replayed from recorded-shape responses in
 * `test/fixtures/fixed/`: no Firecrawl call leaves the machine.
 */
import { describe, expect, it, vi } from 'vitest';

import { gather, listingLocation, nameFromTitle, pickPages, recordText, sameName } from '../../src/fixed/gather.ts';
import type { SearchOptions, Sources } from '../../src/fixed/sources.ts';
import recorded from '../fixtures/fixed/example-roofing.json';

type Call = { kind: 'map' | 'scrape' | 'run' | 'search'; target: string; options?: unknown };

/** Sources that answer from the recording and log every call in order. */
function replay(overrides: Partial<Sources> = {}) {
  const calls: Call[] = [];
  const pages = recorded.pages as Record<string, { title: string; markdown: string }>;
  const alexandria = recorded.alexandria as Record<string, unknown>;
  const sources: Sources = {
    map: async (url) => (calls.push({ kind: 'map', target: url }), recorded.map),
    scrape: async (url) => (calls.push({ kind: 'scrape', target: url }), pages[url] ? { url, ...pages[url] } : null),
    run: async (provider, capability, options) => {
      calls.push({ kind: 'run', target: `${provider} ${capability}`, options });
      return alexandria[`${provider} ${capability}`] ?? null;
    },
    search: async (query, options: SearchOptions) => (calls.push({ kind: 'search', target: query, options }), recorded.search),
    ...overrides,
  };
  return { calls, sources };
}

const directoriesFor = (text: string) => (/roof/i.test(text) ? ['angi.com', 'homeadvisor.com'] : []);

describe('gather', () => {
  it('reads the website before any other source, then the same steps every time', async () => {
    const { calls, sources } = replay();
    await gather('https://www.example-roofing.com/', sources, { directoriesFor });
    const firstOther = calls.findIndex((c) => c.kind === 'run' || c.kind === 'search');
    expect(calls.slice(0, firstOther).map((c) => c.kind)).toEqual(['map', 'scrape', 'scrape', 'scrape', 'scrape', 'scrape']);
    expect(calls.slice(firstOther).map((c) => c.target)).toEqual([
      // The site check's phone speed starts as soon as the pages are read.
      'crux vitals/current',
      'firecrawl-maps businesses/search',
      'firecrawl-maps businesses/reviews',
      'firecrawl-maps businesses/rating_trend',
      // Ads by the site's domain; with none, by the advertiser's name.
      'adstransparency-google-com ad-transparency/list_ads',
      'predictleads companies/technology-detections',
      'bbb-business-profiles-ratings-complaint businesses/search',
      'indeed-com jobs/search',
      'adstransparency-google-com ad-transparency/search_advertisers',
      // The start date of the BBB row that is this business.
      'bbb-business-profiles-ratings-complaint businesses/profile',
      'Example Roofing',
    ]);
  });

  it('turns every source into documents with the url they came from', async () => {
    const { sources } = replay();
    const g = await gather('https://www.example-roofing.com/', sources, { directoriesFor, now: () => new Date('2026-12-28') });
    expect(g).toMatchObject({ domain: 'example-roofing.com', name: 'Example Roofing', location: 'Springfield, IL', searches: 1 });
    // What finds the business again among the places a Maps search shows.
    expect(g.place).toEqual({ featureId: '0x8:0x9', placeId: 'ChIJours', latitude: 39.78, longitude: -89.65, location: 'Springfield, IL' });
    expect(g.docs.map((d) => [d.kind, d.url])).toEqual([
      ['site', 'https://www.example-roofing.com/'],
      ['site', 'https://www.example-roofing.com/about'],
      ['site', 'https://www.example-roofing.com/services'],
      ['site', 'https://www.example-roofing.com/contact'],
      ['site', 'https://www.example-roofing.com/careers'],
      ['listing', 'https://maps.firecrawl.dev/place/0x8%3A0x9'],
      ['reviews', 'https://maps.firecrawl.dev/place/0x8%3A0x9'],
      ['trend', 'https://maps.firecrawl.dev/place/0x8%3A0x9'],
      ['tech', 'https://example-roofing.com'],
      ['bbb', 'https://www.bbb.org/us/il/springfield/profile/roofing-contractors/example-roofing-0001'],
      ['directory', 'https://www.angi.com/companylist/us/il/springfield/example-roofing-reviews-1.htm'],
    ]);
    const text = (kind: string) => g.docs.find((d) => d.kind === kind)!.text;
    // The listing that links to this website, not the first or best-rated one.
    expect(text('listing')).toContain('Rating: 4.3 from 87 reviews');
    expect(text('listing')).toContain('Hours: Monday 7 AM–5 PM; Sunday Closed');
    expect(text('reviews')).toContain('took a week and three calls to get a quote.\nNo owner reply');
    expect(text('reviews')).toContain('Owner reply: Thanks for trusting us!');
    // Customer photos in reviews, for the Profile Upkeep item.
    expect(text('reviews')).toContain('5 stars, a month ago, with 1 customer photo: Fast repair after the storm.');
    expect(text('reviews')).toContain('1 of the 3 newest reviews include customer photos');
    expect(text('trend')).toBe('2026-11: 3 reviews, average 3.7, 0 owner replies\n2026-10: 5 reviews, average 4.6, 1 owner replies\nOwner replied to 13% of the last 8 reviews');
    // Another business on the same BBB page is left out.
    expect(text('bbb')).not.toContain('Springfield Gutter');
    expect(text('tech')).toContain('relationships.technology.data.id: wordpress');
    expect(g.checked).toEqual(['Google ads: none found', 'Booking and contact links: none found on the pages read', 'Mobile speed: could not be measured this time']);
    // The home page says 2009 and the BBB says 2012.
    expect(g.yearsInBusiness).toBe(17);
    expect(g.measured).toEqual([
      {
        field: 'years_in_business',
        value: ['17 years in business, since 2009 (example-roofing.com)', 'Other dates found: 2012 (BBB profile)'],
        url: 'https://www.example-roofing.com/',
        quote: 'Family-owned roofers repairing and replacing roofs for Springfield homeowners since 2009.',
      },
    ]);
  });

  it('adds the site check’s link results and measured facts', async () => {
    const { sources } = replay({
      scrape: async (url) => (url.endsWith('/contact') ? { url, title: 'Contact', markdown: '[Request A Free Estimate](/estimate)' } : null),
      probe: async () => ({ status: 404 }),
    });
    const g = await gather('https://www.example-roofing.com/', sources);
    expect(g.measured.filter((m) => m.field !== 'years_in_business').map((m) => [m.field, m.url])).toEqual([['site_links', 'https://www.example-roofing.com/estimate']]);
    expect(g.docs.find((d) => d.url === 'https://www.example-roofing.com/estimate')).toMatchObject({ kind: 'site', title: 'Link check: Request A Free Estimate' });
  });

  it('takes a BBB date only from the profile of this website, or of its city when it lists none', async () => {
    const profile = recorded.alexandria['bbb-business-profiles-ratings-complaint businesses/profile'];
    const years = async (over: object, city = 'Springfield') => {
      const { sources } = replay({ scrape: async (url) => ({ url, title: 'Example Roofing', markdown: 'Roofs.' }) });
      const run = sources.run;
      sources.run = async (provider, capability, options) => {
        if (capability === 'businesses/profile') return { ...profile, ...over };
        if (provider.startsWith('bbb')) return { results: [{ name: 'Example Roofing', city, state: 'IL', bbb_id: '0001', business_id: '90001' }] };
        return run(provider, capability, options);
      };
      return (await gather('https://www.example-roofing.com/', sources, { now: () => new Date('2026-12-28') })).yearsInBusiness;
    };
    expect(await years({})).toBe(14);
    expect(await years({ website: 'https://another-roofer.example/' })).toBeNull();
    expect(await years({ website: null })).toBe(14);
    expect(await years({ website: null }, 'Peoria')).toBeNull();
  });

  it('uses the oldest review only when every review was read', async () => {
    const years = async (has_more: boolean) => {
      const { sources } = replay({ scrape: async (url) => ({ url, title: 'Example Roofing', markdown: 'Roofs.' }) });
      const run = sources.run;
      sources.run = async (provider, capability, options) => {
        if (provider.startsWith('bbb')) return null;
        if (capability === 'businesses/reviews') return { has_more, reviews: [{ rating: 5, text: 'Good', published_at_ms: Date.parse('2016-04-02') }] };
        return run(provider, capability, options);
      };
      return (await gather('https://www.example-roofing.com/', sources, { now: () => new Date('2026-12-28') })).yearsInBusiness;
    };
    expect(await years(false)).toBe(10);
    expect(await years(true)).toBeNull();
  });

  it('searches from the city and only the industry’s directories', async () => {
    const { calls, sources } = replay();
    await gather('https://www.example-roofing.com/', sources, { directoriesFor });
    expect(calls.find((c) => c.target === 'bbb-business-profiles-ratings-complaint businesses/search')!.options).toEqual({ query: 'Example Roofing', location: 'Springfield, IL' });
    expect(calls.find((c) => c.target === 'indeed-com jobs/search')!.options).toEqual({ query: 'Example Roofing', location: 'Springfield, IL', limit: 20 });
    expect(calls.find((c) => c.kind === 'search')!.options).toEqual({ limit: 3, includeDomains: ['angi.com', 'homeadvisor.com'], location: 'Springfield, IL' });
  });

  it('runs no search when the industry has no directories', async () => {
    const { calls, sources } = replay();
    const g = await gather('https://www.example-roofing.com/', sources);
    expect(calls.some((c) => c.kind === 'search')).toBe(false);
    expect(g.searches).toBe(0);
  });

  it('notes a failed source and carries on', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { sources } = replay({
      run: async (provider) => {
        if (provider === 'firecrawl-maps') throw new Error('upstream 502');
        return null;
      },
    });
    const g = await gather('https://www.example-roofing.com/', sources, { directoriesFor });
    expect(g.location).toBeNull();
    expect(g.checked).toContain('Maps listing: could not be checked this time');
    expect(g.docs.filter((d) => d.kind === 'site')).toHaveLength(5);
  });

  it('reads the home page alone when the site has no map', async () => {
    const { sources } = replay({ map: async () => { throw new Error('map failed'); } });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const g = await gather('https://www.example-roofing.com/', sources);
    expect(g.docs.filter((d) => d.kind === 'site').map((d) => d.url)).toEqual(['https://www.example-roofing.com/']);
    expect(g.checked).toContain('Website pages: could not be checked this time');
  });
});

describe('gather pieces', () => {
  it('picks the home page and one page of each key kind from the site only', () => {
    expect(pickPages('https://www.example-roofing.com/', recorded.map, 8)).toEqual([
      'https://www.example-roofing.com/',
      'https://www.example-roofing.com/about',
      'https://www.example-roofing.com/services',
      'https://www.example-roofing.com/contact',
      'https://www.example-roofing.com/careers',
    ]);
    expect(pickPages('https://www.example-roofing.com/', recorded.map, 2)).toHaveLength(2);
  });

  it('matches names without case, punctuation or legal endings', () => {
    expect(sameName('Example Roofing LLC', 'Example Roofing')).toBe(true);
    expect(sameName('Smith & Sons', 'smith and sons inc.')).toBe(true);
    expect(sameName('Springfield Gutter Co', 'Example Roofing')).toBe(false);
    expect(sameName('', 'Example Roofing')).toBe(false);
  });

  it('reads the name from a page title and the city from a listing', () => {
    expect(nameFromTitle('Example Roofing | Springfield Roofers', 'example-roofing.com')).toBe('Example Roofing');
    expect(nameFromTitle('', 'example-roofing.com')).toBe('example-roofing.com');
    expect(listingLocation({ address_lines: ['1 Main St', 'Austin, tx 78701'] })).toBe('Austin, TX');
    expect(listingLocation({ address: '1 Main St, Austin, TX 78701' })).toBe('Austin, TX');
    expect(listingLocation({})).toBeNull();
  });

  it('writes a record as key and value text, four levels deep', () => {
    expect(recordText({ name: 'A', tags: ['x', 'y'], attributes: { grade: 'A+', a: { b: { c: { d: 'too deep' } }, tool: 'WordPress' } }, empty: null })).toBe(
      'name: A; tags: x, y; attributes.grade: A+; attributes.a.tool: WordPress',
    );
  });
});
