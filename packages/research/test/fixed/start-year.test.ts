/** Years in business from recorded-shape BBB profiles, page text and reviews. No network. */
import { describe, expect, it } from 'vitest';

import { startYear, type StartYearInput, yearOnPage } from '../../src/fixed/start-year.ts';

const now = new Date('2026-12-28T12:00:00Z');
const PROFILE = 'https://www.bbb.org/us/il/springfield/profile/roofing-contractors/example-roofing-0001';
const MAPS = 'https://maps.firecrawl.dev/place/0x8%3A0x9';
const bbb = { website: 'https://example-roofing.com', profile_url: PROFILE, dates: { business_started: '2012-05-01', incorporated: '2013-01-08' } };
const page = (markdown: string) => ({ url: 'https://example-roofing.com/about', title: 'About', markdown });
const run = (over: Partial<StartYearInput> = {}) => startYear({ name: 'Example Roofing', domain: 'example-roofing.com', pages: [], bbb: null, reviews: [], listingUrl: MAPS, now, ...over });

describe('startYear', () => {
  it('counts from the BBB start date and names the BBB', () => {
    expect(run({ bbb })).toEqual({
      years: 14,
      checked: [],
      measured: { field: 'years_in_business', value: ['14 years in business, since 2012 (BBB profile)'], url: PROFILE, quote: 'BBB lists the business as started on 2012-05-01' },
    });
  });

  it('takes the earliest year when sources disagree, and lists the others', () => {
    const r = run({ bbb, pages: [page('We have served Springfield since 2009.')], reviews: [{ published_at_ms: Date.parse('2016-04-02') }, { published_at_ms: Date.parse('2020-01-01') }] });
    expect(r.years).toBe(17);
    expect(r.measured!.value).toEqual(['17 years in business, since 2009 (example-roofing.com)', 'Other dates found: 2012 (BBB profile); 2016 (oldest Google review)']);
    expect(r.measured).toMatchObject({ url: 'https://example-roofing.com/about', quote: 'We have served Springfield since 2009.' });
  });

  it('says "at least" when only a review shows the age', () => {
    expect(run({ reviews: [{ published_at_ms: Date.parse('2016-04-02') }] }).measured).toEqual({
      field: 'years_in_business',
      value: ['At least 10 years in business, since 2016 (oldest Google review)'],
      url: MAPS,
      quote: 'The oldest Google review is from 2016-04-02',
    });
    expect(run({ reviews: [{ published_at_ms: Date.parse('2026-04-02') }] }).measured!.value).toEqual(['In business since at least 2026 (oldest Google review)']);
  });

  it('says a business that began this year started in it', () => {
    expect(run({ pages: [page('We opened in 2026.')] })).toMatchObject({ years: 0, measured: { value: ['Started in 2026 (example-roofing.com)'] } });
  });

  it('finds nothing rather than guess', () => {
    const none = { measured: null, years: null, checked: ['Years in business: no start year on the website, a BBB profile or the reviews'] };
    expect(run()).toEqual(none);
    expect(run({ bbb: { dates: { business_started: '2031-01-01' } }, reviews: [{ published_at_ms: null }], pages: [page('Roof repair and replacement.')] })).toEqual(none);
  });
});

describe('yearOnPage', () => {
  const year = (text: string) => yearOnPage(text, 'Example Roofing', 2026)?.year ?? null;

  it('reads how a business says when it began', () => {
    expect(year('Family-owned and operated since 1987.')).toBe(1987);
    expect(year('**Est. 1998**')).toBe(1998);
    expect(year('Example Roofing was founded in 2003 by two brothers.')).toBe(2003);
    expect(year('Our company was established in 1974. We rebuilt the shop in 2010.')).toBe(1974);
    expect(year('[Serving Springfield since 1995](/about)')).toBe(1995);
  });

  it('leaves out years about something else', () => {
    expect(year('Members of the Chamber since 1985.')).toBeNull();
    expect(year('We are BBB accredited since 2011.')).toBeNull();
    expect(year('The shingle maker was founded in 1886.')).toBeNull();
    expect(year('Prices for materials have doubled since 2020.')).toBeNull();
    expect(year('© 2004 Example Roofing')).toBeNull();
    expect(year('Our crews serve you since 2090.')).toBeNull();
  });

  it('takes the earliest of several on one page', () => {
    expect(year('Serving Peoria since 2015.\n\nIn business since 1999, we are local.')).toBe(1999);
  });
});
