/**
 * How long the business has run, read in code from its BBB profile, its own
 * pages and its oldest Google review. The earliest credible year wins, and the
 * others are listed beside it. Nothing is guessed: with no year, it is not found.
 */
import type { Measured } from './site-check.ts';
import type { Page } from './sources.ts';

/** The parts of a BBB profile this reads. */
export interface BbbProfile {
  website?: string | null;
  profile_url?: string | null;
  dates?: { business_started?: string | null; business_started_locally?: string | null; incorporated?: string | null } | null;
}

interface Found {
  year: number;
  /** Where it was read, for "since 2012 (BBB profile)". */
  from: string;
  url: string;
  quote: string;
}

const EARLIEST = 1800;
const YEAR = '(1[89]\\d{2}|20\\d{2})';
/** "since 1998" and "established in 1998", with the year. */
const SINCE = new RegExp(`\\bsince\\s+${YEAR}\\b`, 'i');
const FOUNDED = new RegExp(`\\b(?:established|estab\\.?|est\\.?|founded|started|opened|in business)(?:\\s+(?:in|since|our doors in|the business in|the company in))?[\\s:]+${YEAR}\\b`, 'i');
/** Words that make a "since" about the business itself. */
const OURSELVES = /\b(we|we've|our|us|family|locally|owned|operated|operating|serving|served|proudly|trusted|in business|providing|helping|business|company)\b/i;
/** A date for something else: a membership, a licence, a partner or a rule. */
const OTHER = /\b(members?|membership|accredited|licen[sc]ed|certified|partners?|dealers?|manufacturers?|regulated|required|law|according|study|survey|city was|town was)\b/i;

/** The first year a page says the business began, with its sentence. */
export function yearOnPage(markdown: string, name: string, thisYear: number): { year: number; quote: string } | null {
  const text = markdown.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`#>|]/g, ' ');
  const hits = text
    .split(/\n+|(?<=[a-z)][.!?])\s+(?=[A-Z])/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .flatMap((s) => {
      const founded = FOUNDED.exec(s);
      const m = founded ?? SINCE.exec(s);
      const year = Number(m?.[1]);
      if (!m || year < EARLIEST || year > thisYear || OTHER.test(s)) return [];
      // A line that is little more than the date is the site's own "Est. 1998".
      const own = OURSELVES.test(s) || (name && s.toLowerCase().includes(name.toLowerCase())) || s.split(' ').length <= 5;
      return own ? [{ year, quote: s.length <= 160 ? s : s.slice(Math.max(0, m.index - 100), m.index + m[0].length).trim() }] : [];
    });
  return hits.sort((a, b) => a.year - b.year)[0] ?? null;
}

export interface StartYearInput {
  name: string;
  domain: string;
  pages: Page[];
  bbb: BbbProfile | null;
  /** The listing's reviews, only when every one of them was read: otherwise the oldest is not known. */
  reviews: { published_at_ms?: number | null }[];
  listingUrl: string | null;
  now: Date;
}

export interface StartYearResult {
  measured: Measured | null;
  /** Years in business, or null when no start was found. */
  years: number | null;
  checked: string[];
}

export function startYear({ name, domain, pages, bbb, reviews, listingUrl, now }: StartYearInput): StartYearResult {
  const thisYear = now.getUTCFullYear();
  const found: Found[] = [];

  const started = bbb?.dates?.business_started ?? bbb?.dates?.business_started_locally ?? bbb?.dates?.incorporated;
  const bbbYear = Number(started?.slice(0, 4));
  if (started && bbbYear >= EARLIEST && bbbYear <= thisYear) {
    found.push({ year: bbbYear, from: 'BBB profile', url: bbb?.profile_url ?? 'https://www.bbb.org/', quote: `BBB lists the business as started on ${started}` });
  }

  const said = pages
    .flatMap((p) => {
      const y = yearOnPage(p.markdown, name, thisYear);
      return y ? [{ ...y, from: domain, url: p.url }] : [];
    })
    .sort((a, b) => a.year - b.year)[0];
  if (said) found.push(said);

  const times = reviews.map((r) => r.published_at_ms).filter((t): t is number => typeof t === 'number' && t > 0 && t <= now.getTime());
  if (times.length && listingUrl) {
    const oldest = new Date(Math.min(...times));
    found.push({ year: oldest.getUTCFullYear(), from: 'oldest Google review', url: listingUrl, quote: `The oldest Google review is from ${oldest.toISOString().slice(0, 10)}` });
  }

  // Stable: sources that agree keep the order above, the BBB profile first.
  const [first, ...others] = found.sort((a, b) => a.year - b.year);
  if (!first) return { measured: null, years: null, checked: ['Years in business: no start year on the website, a BBB profile or the reviews'] };
  const years = thisYear - first.year;
  // A business is at least as old as its first review.
  const atLeast = first.from === 'oldest Google review';
  const length = `${years} year${years === 1 ? '' : 's'} in business`;
  const age = years === 0 ? `${atLeast ? 'In business since at least' : 'Started in'} ${first.year}` : `${atLeast ? 'At least ' : ''}${length}, since ${first.year}`;
  const value = [
    `${age} (${first.from})`,
    ...(others.length ? [`Other dates found: ${others.map((o) => `${o.year} (${o.from})`).join('; ')}`] : []),
  ];
  return { measured: { field: 'years_in_business', value, url: first.url, quote: first.quote }, years, checked: [] };
}
