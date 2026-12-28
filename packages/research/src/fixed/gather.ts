/**
 * The fixed research steps a pre-call report runs for every business, always in
 * this order and with no model choosing: read the business's own website, then
 * its Maps listing, reviews and rating trend, then the tools it uses, its ads,
 * its BBB profile and its job posts, then its industry's directories. Beside
 * them, the site check opens the booking and contact links and measures the
 * home page's speed on a phone. Each step
 * becomes readable documents with the url they came from, so whatever is later
 * quoted from them can be checked word for word.
 */
import { googleAds } from './google-ads.ts';
import type { Place } from './map-pack.ts';
import { checkSite, type Measured } from './site-check.ts';
import type { Page, Sources } from './sources.ts';
import { type BbbProfile, startYear } from './start-year.ts';

export type DocKind = 'site' | 'listing' | 'reviews' | 'trend' | 'tech' | 'ads' | 'bbb' | 'jobs' | 'directory' | 'search';

/** Something the research read, as plain text, with where it came from. */
export interface Doc {
  kind: DocKind;
  url: string;
  title: string;
  text: string;
}

export interface Gathered {
  website: string;
  domain: string;
  /** The business name, from its Maps listing or its home page title. */
  name: string;
  /** "City, ST" from the Maps listing, or null when no listing was found. */
  location: string | null;
  /** The Maps listing's ids and coordinates, when one was found. */
  place?: Place;
  docs: Doc[];
  /** Facts measured in code, such as the link and speed checks, that no model fills in. */
  measured: Measured[];
  /** Years in business, or null when no start year was found. */
  yearsInBusiness?: number | null;
  /** What was checked and came back empty or failed, in plain words. */
  checked: string[];
  /** Web searches already spent (the directory search). */
  searches: number;
}

export interface GatherOptions {
  /** Directory sites for the business's industry, from its site's text. */
  directoriesFor?: (siteText: string) => string[];
  /** Pages read from the site, home page included. */
  maxPages?: number;
  /** Characters kept per page. */
  pageChars?: number;
  now?: () => Date;
}

/** Pages that say what a business sells, how to buy and who it is, in reading order. */
const KEY_PAGES: RegExp[] = [
  /\/(about|about-us|our-story|who-we-are)\/?$/,
  /\/(services?|what-we-do|treatments?|practice-areas?|solutions?)\/?$/,
  /\/(pricing|prices|rates|cost|fees|specials|offers?)\/?$/,
  /\/(contact|contact-us|book|booking|appointments?|schedule|request-a-quote|quote|estimate|free-estimate|get-started)\/?$/,
  /\/(locations?|service-areas?|areas-we-serve)\/?$/,
  /\/(team|our-team|staff|meet-the-team|doctors?)\/?$/,
  /\/(faq|faqs)\/?$/,
  /\/(careers|jobs|join-our-team)\/?$/,
];

export const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, '').toLowerCase();

/** The home page and up to `max - 1` key pages from the site's links, one per kind. */
export function pickPages(website: string, links: string[], max: number): string[] {
  const domain = hostOf(website);
  const own = links.filter((l) => {
    try {
      return hostOf(l) === domain;
    } catch {
      return false;
    }
  });
  const picked = [website];
  for (const pattern of KEY_PAGES) {
    if (picked.length >= max) break;
    const hit = own.filter((l) => pattern.test(new URL(l).pathname.toLowerCase())).sort((a, b) => a.length - b.length)[0];
    if (hit && !picked.includes(hit)) picked.push(hit);
  }
  return picked;
}

const norm = (s: string) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

/** Whether two business names are the same business, ignoring case, punctuation and legal endings. */
export function sameName(a: string, b: string): boolean {
  const strip = (s: string) => norm(s).replace(/\b(llc|inc|ltd|co|corp|company|pllc|pc|the)\b/g, '').replace(/\s+/g, ' ').trim();
  const x = strip(a);
  const y = strip(b);
  return !!x && !!y && (x.includes(y) || y.includes(x));
}

/** The business name from a page title: the part before a separator. */
export function nameFromTitle(title: string, domain: string): string {
  const first = title.split(/\s[|–—-]\s|\s·\s/)[0]?.trim();
  return first && first.length <= 60 ? first : domain;
}

interface Listing {
  name?: string;
  address?: string;
  address_lines?: string[];
  phone?: string | null;
  website?: string | null;
  categories?: string[];
  rating?: number | null;
  review_count?: number | null;
  feature_id?: string;
  place_id?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  maps_url?: string;
  business_status?: string;
  name_match?: string;
  opening_hours?: { day: string; hours: string[] }[];
}

interface Review {
  rating?: number;
  relative_time?: string;
  published_at_ms?: number | null;
  text?: string | null;
  owner_response?: string | { text?: string } | null;
  /** Photos the customer added to the review. */
  images?: string[] | null;
}

interface Trend {
  months?: { month: string; review_count: number; average_rating: number | null; owner_responses: number }[];
  summary?: { owner_response_rate?: number; sample_size?: number };
  source_url?: string;
}

/** The listing whose website is this business's site, or else one Maps matched by exact name. */
export function pickListing(results: Listing[], domain: string): Listing | null {
  const bySite = results.find((r) => {
    try {
      return !!r.website && hostOf(r.website) === domain;
    } catch {
      return false;
    }
  });
  return bySite ?? results.find((r) => r.name_match === 'exact') ?? null;
}

/** "City, ST" from the listing's last address line. */
export function listingLocation(l: Listing): string | null {
  const line = l.address_lines?.at(-1) ?? l.address?.split(',').slice(-2).join(',');
  const m = line?.match(/^\s*([^,]+),\s*([A-Za-z]{2})\b/);
  return m ? `${m[1]!.trim()}, ${m[2]!.toUpperCase()}` : null;
}

export function listingText(l: Listing): string {
  const lines = [
    `Name: ${l.name ?? ''}`,
    l.address && `Address: ${l.address}`,
    l.phone && `Phone: ${l.phone}`,
    l.categories?.length && `Categories: ${l.categories.join(', ')}`,
    l.rating != null && `Rating: ${l.rating} from ${l.review_count ?? 0} reviews`,
    l.business_status && `Status: ${l.business_status}`,
    l.website && `Website: ${l.website}`,
    l.opening_hours?.length && `Hours: ${l.opening_hours.map((h) => `${h.day} ${h.hours.join(', ') || 'Closed'}`).join('; ')}`,
  ];
  return lines.filter(Boolean).join('\n');
}

const replyText = (r: Review['owner_response']) => (typeof r === 'string' ? r : r?.text ?? null);

export function reviewsText(reviews: Review[]): string {
  const photos = (r: Review) => r.images?.length ?? 0;
  const lines = reviews
    .filter((r) => r.text)
    .map((r) => {
      const reply = replyText(r.owner_response);
      const pics = photos(r) ? `, with ${photos(r)} customer photo${photos(r) === 1 ? '' : 's'}` : '';
      return `${r.rating ?? '?'} stars, ${r.relative_time ?? ''}${pics}: ${r.text!.replace(/\s+/g, ' ').trim()}\n${reply ? `Owner reply: ${reply.replace(/\s+/g, ' ').trim()}` : 'No owner reply'}`;
    });
  const withPhotos = reviews.filter((r) => photos(r) > 0).length;
  lines.push(`${withPhotos} of the ${reviews.length} newest reviews include customer photos`);
  return lines.join('\n\n');
}

export function trendText(t: Trend): string {
  const months = (t.months ?? []).map(
    (m) => `${m.month}: ${m.review_count} reviews, average ${m.average_rating == null ? 'none' : m.average_rating.toFixed(1)}, ${m.owner_responses} owner replies`,
  );
  const rate = t.summary?.owner_response_rate;
  if (rate != null) months.push(`Owner replied to ${Math.round(rate * 100)}% of the last ${t.summary?.sample_size ?? ''} reviews`.replace(/\s+reviews$/, ' reviews'));
  return months.join('\n');
}

/** The records of an Alexandria answer, wherever the provider puts them. */
export function recordsOf(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  if (!data || typeof data !== 'object') return [];
  for (const key of ['results', 'data', 'advertisers', 'jobs', 'items']) {
    const v = (data as Record<string, unknown>)[key];
    if (Array.isArray(v)) return v as Record<string, unknown>[];
  }
  return [];
}

/** One record as "key: value" text, nested objects up to four levels down. */
export function recordText(record: Record<string, unknown>): string {
  const parts: string[] = [];
  const add = (key: string, v: unknown, depth: number) => {
    if (v == null || v === '') return;
    if (Array.isArray(v)) {
      const items = v.filter((x) => typeof x !== 'object').map(String);
      if (items.length) parts.push(`${key}: ${items.join(', ')}`);
    } else if (typeof v === 'object') {
      if (depth < 4) for (const [k, v2] of Object.entries(v)) add(`${key}.${k}`, v2, depth + 1);
    } else parts.push(`${key}: ${String(v)}`);
  };
  for (const [k, v] of Object.entries(record)) add(k, v, 1);
  return parts.join('; ');
}

const urlIn = (r: Record<string, unknown>) =>
  ['url', 'profile_url', 'source_url', 'maps_url'].map((k) => r[k]).find((v): v is string => typeof v === 'string' && /^https?:\/\//.test(v));

const BBB = 'bbb-business-profiles-ratings-complaint';

/**
 * The BBB profile, with its start date, of the first search row that is this
 * business: a shared name is not enough, so its website must be this one, or,
 * when it lists none, its city.
 */
async function bbbProfile(rows: Record<string, unknown>[], { domain, location }: { domain: string; location: string | null }, read: (options: Record<string, unknown>) => Promise<unknown>): Promise<BbbProfile | null> {
  const inTown = (r: Record<string, unknown>) => !!location && `${r.city}, ${r.state}`.toLowerCase() === location.toLowerCase();
  // Rows in the business's own city first; one read, as each costs a call.
  const row = [...rows].sort((a, b) => Number(inTown(b)) - Number(inTown(a))).find((r) => r.bbb_id && r.business_id);
  if (!row) return null;
  const profile = (await read({ bbb_id: row.bbb_id, business_id: row.business_id })) as BbbProfile | null;
  if (!profile) return null;
  if (!profile.website) return inTown(row) ? profile : null;
  return URL.canParse(profile.website) && hostOf(profile.website) === domain ? profile : null;
}

/** Runs every fixed step for one business. Nothing here throws: a failed step is noted in `checked`. */
export async function gather(website: string, sources: Sources, options: GatherOptions = {}): Promise<Gathered> {
  const { maxPages = 8, pageChars = 6000, directoriesFor, now = () => new Date() } = options;
  const domain = hostOf(website);
  const docs: Doc[] = [];
  const checked: string[] = [];
  const attempt = async <T>(what: string, work: () => Promise<T>): Promise<T | null> => {
    try {
      return await work();
    } catch (error) {
      console.warn(`[REPORT] ${what} failed for ${domain}: ${(error as Error).message}`);
      checked.push(`${what}: could not be checked this time`);
      return null;
    }
  };

  // 1. The business's own website.
  const links = (await attempt('Website pages', () => sources.map(website))) ?? [];
  const pages = (await Promise.all(pickPages(website, links, maxPages).map((u) => sources.scrape(u).catch(() => null)))).filter((p): p is Page => !!p);
  for (const p of pages) docs.push({ kind: 'site', url: p.url, title: p.title, text: p.markdown.slice(0, pageChars) });
  if (pages.length === 0) checked.push('Website: no page could be read');
  let name = nameFromTitle(pages[0]?.title ?? '', domain);

  // The site check runs beside the other steps: its links, and its speed on a phone.
  const siteCheck = checkSite(website, pages, sources);

  // 2. The Maps listing, its reviews and its monthly rating trend.
  let location: string | null = null;
  let place: Place | undefined;
  let listingUrl: string | null = null;
  /** Every review the listing has, or none when there are more than one read brings. */
  let allReviews: Review[] = [];
  const found = await attempt('Maps listing', () => sources.run('firecrawl-maps', 'businesses/search', { query: name === domain ? domain : name, limit: 10 }));
  const listing = found ? pickListing(recordsOf(found) as Listing[], domain) : null;
  if (listing?.feature_id) {
    name = listing.name ?? name;
    location = listingLocation(listing);
    place = { featureId: listing.feature_id, placeId: listing.place_id ?? null, latitude: listing.latitude ?? null, longitude: listing.longitude ?? null, location };
    const url = listing.maps_url ?? `https://www.google.com/maps/search/${encodeURIComponent(name)}`;
    listingUrl = url;
    docs.push({ kind: 'listing', url, title: `${name} on Maps`, text: listingText(listing) });
    const [reviews, trend] = await Promise.all([
      attempt('Maps reviews', () => sources.run('firecrawl-maps', 'businesses/reviews', { feature_id: listing.feature_id, count: 60, sort: 'newest' })),
      attempt('Rating trend', () => sources.run('firecrawl-maps', 'businesses/rating_trend', { feature_id: listing.feature_id })),
    ]);
    const read = reviews as { reviews?: Review[]; has_more?: boolean } | null;
    const reviewList = read?.reviews ?? [];
    if (read?.has_more === false) allReviews = reviewList;
    if (reviewList.length) docs.push({ kind: 'reviews', url, title: `Reviews of ${name}`, text: reviewsText(reviewList) });
    else if (reviews) checked.push('Maps reviews: none with text');
    const t = trend as Trend | null;
    if (t?.months?.length) docs.push({ kind: 'trend', url: t.source_url ?? url, title: `Monthly rating trend for ${name}`, text: trendText(t) });
  } else if (found) checked.push('Maps listing: no listing links to this website');

  // 3. Tools on the site, Google ads, BBB profile and job posts.
  const records = async (what: string, kind: DocKind, provider: string, capability: string, opts: Record<string, unknown>, mine: (r: Record<string, unknown>) => boolean, fallbackUrl: string): Promise<Record<string, unknown>[]> => {
    const data = await attempt(what, () => sources.run(provider, capability, opts));
    if (data == null) return [];
    const rows = recordsOf(data).filter(mine).slice(0, 15);
    if (rows.length === 0) {
      checked.push(`${what}: none found`);
      return [];
    }
    docs.push({ kind, url: urlIn(rows[0]!) ?? fallbackUrl, title: what, text: rows.map(recordText).join('\n').slice(0, pageChars) });
    return rows;
  };
  const named = (r: Record<string, unknown>) => sameName(String(r.name ?? r.bbb_name ?? r.display_name ?? r.legal_name ?? r.employer ?? r.company ?? ''), name);
  const mentions = (r: Record<string, unknown>) => norm(JSON.stringify(r)).includes(norm(name));
  const [ads, , bbbRows] = await Promise.all([
    googleAds(domain, name, sources, (advertiser) => sameName(advertiser, name)),
    records('Tools on the website', 'tech', 'predictleads', 'companies/technology-detections', { company_id_or_domain: domain, limit: 100 }, () => true, `https://${domain}`),
    records('BBB profile', 'bbb', BBB, 'businesses/search', { query: name, ...(location && { location }) }, named, 'https://www.bbb.org/'),
    records('Job posts', 'jobs', 'indeed-com', 'jobs/search', { query: name, ...(location && { location }), limit: 20 }, mentions, 'https://www.indeed.com/'),
  ]);
  docs.push(...ads.docs);
  checked.push(...ads.checked);

  const bbb = await bbbProfile(bbbRows, { domain, location }, (opts) => attempt('BBB start date', () => sources.run(BBB, 'businesses/profile', opts)));
  const start = startYear({ name, domain, pages, bbb, reviews: allReviews, listingUrl, now: now() });
  checked.push(...start.checked);

  // 4. The industry's directories, searched from the business's city.
  let searches = 0;
  const directories = directoriesFor?.(pages.map((p) => `${p.title}\n${p.markdown.slice(0, 2000)}`).join('\n')) ?? [];
  if (directories.length) {
    searches++;
    const hits = await attempt('Industry directories', () => sources.search(name, { limit: 3, includeDomains: directories, ...(location && { location }) }));
    const mine = (hits ?? []).filter((h) => sameName(h.title, name) || norm(h.markdown.slice(0, 3000)).includes(norm(name)));
    for (const h of mine) docs.push({ kind: 'directory', url: h.url, title: h.title, text: h.markdown.slice(0, pageChars) });
    if (hits && mine.length === 0) checked.push(`Industry directories (${directories.join(', ')}): no profile found`);
  }

  const site = await siteCheck;
  docs.push(...site.docs);
  checked.push(...site.checked);

  return { website, domain, name, location, ...(place && { place }), docs, measured: [...start.measured ? [start.measured] : [], ...site.measured, ...ads.measured], yearsInBusiness: start.years, checked, searches };
}
