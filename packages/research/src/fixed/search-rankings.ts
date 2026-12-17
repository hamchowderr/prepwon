/**
 * Search rankings per service: the Google keywords the business's domain ranks
 * for (DataForSEO Labs through Firecrawl), matched in code to each service the
 * report found. A service with no matching keyword is "no ranking found".
 * DataForSEO Labs takes countries, not cities (a city `location_name` is
 * refused, checked 2026-12-17), so rankings are for the United States.
 */
import type { Doc } from './gather.ts';
import type { Measured } from './site-check.ts';
import type { Sources } from './sources.ts';

/** The United States in DataForSEO's location list. */
export const US_LOCATION_CODE = 2840;

/** Keywords read per report: DataForSEO's default page, 6 credits. */
export const RANKED_KEYWORDS_LIMIT = 100;

export const RANKINGS_SOURCE_URL = 'https://dataforseo.com/apis/dataforseo-labs-api';

export interface RankedKeyword {
  keyword: string;
  position: number;
  url: string;
  volume: number | null;
}

interface Item {
  keyword_data?: { keyword?: string; keyword_info?: { search_volume?: number | null } };
  ranked_serp_element?: { serp_item?: { type?: string; rank_group?: number; url?: string } };
}

/** The organic keywords in a ranked-keywords answer, wherever the envelope puts them. */
export function rankedKeywords(data: unknown): RankedKeyword[] {
  const d = data as { tasks?: { result?: { items?: Item[] }[] }[] } | null;
  const items = d?.tasks?.[0]?.result?.[0]?.items ?? [];
  return items.flatMap((i) => {
    const keyword = i.keyword_data?.keyword;
    const serp = i.ranked_serp_element?.serp_item;
    if (!keyword || !serp?.rank_group || !serp.url || (serp.type && serp.type !== 'organic')) return [];
    return [{ keyword, position: serp.rank_group, url: serp.url, volume: i.keyword_data?.keyword_info?.search_volume ?? null }];
  });
}

const STOP = new Set(['and', 'or', 'the', 'a', 'an', 'of', 'for', 'to', 'in', 'on', 'with', 'your', 'our', 'service', 'services']);

/** A word's stem for matching, so "homes" and "home", or "roofing", "roofer" and "roof", meet. */
const stem = (w: string) =>
  w.length <= 3
    ? w
    : w
        .replace(/ies$/, 'y')
        .replace(/([^s])s$/, '$1')
        .replace(/(ing|er)$/, '')
        .replace(/e$/, '');

const words = (t: string) =>
  t
    .toLowerCase()
    .replace(/&/g, ' and ')
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !STOP.has(w))
    .map(stem);

/** The keyword with the best position whose words include every word of the service. */
export function bestFor(service: string, keywords: RankedKeyword[]): RankedKeyword | null {
  const need = words(service);
  if (need.length === 0) return null;
  const hits = keywords.filter((k) => {
    const have = new Set(words(k.keyword));
    return need.every((w) => have.has(w));
  });
  return hits.sort((a, b) => a.position - b.position || (b.volume ?? 0) - (a.volume ?? 0))[0] ?? null;
}

export interface RankingsResult {
  docs: Doc[];
  measured: Measured | null;
  /** What could not be checked, in plain words; empty when it ran. */
  checked: string[];
}

/**
 * Each service's best Google position for `domain`, or "no ranking found".
 * Makes no call when there are no services. Never throws.
 */
export async function searchRankings(domain: string, services: string[], sources: Sources): Promise<RankingsResult> {
  const list = [...new Set(services.map((s) => s.trim()).filter(Boolean))];
  if (list.length === 0) return { docs: [], measured: null, checked: ['Search rankings: no services found to check'] };
  let data: unknown;
  try {
    data = await sources.run('dataforseo', 'domains/ranked-keywords', {
      target: domain,
      location_code: US_LOCATION_CODE,
      language_code: 'en',
      item_types: ['organic'],
      // Unsorted, DataForSEO returns keywords in alphabetical order; this keeps the ones that bring the most visits.
      order_by: ['ranked_serp_element.serp_item.etv,desc'],
      limit: RANKED_KEYWORDS_LIMIT,
    });
  } catch (error) {
    console.warn(`[REPORT] Search rankings failed for ${domain}: ${(error as Error).message}`);
    return { docs: [], measured: null, checked: ['Search rankings: could not be checked this time'] };
  }
  if (data == null) return { docs: [], measured: null, checked: ['Search rankings: could not be checked this time'] };

  const keywords = rankedKeywords(data);
  const title = `Google keywords ${domain} ranks for (DataForSEO, United States)`;
  const docText = keywords.length
    ? keywords.map((k) => `"${k.keyword}": position ${k.position}, ${k.url}${k.volume != null ? `, ${k.volume} searches a month` : ''}`).join('\n')
    : `No Google keywords found for ${domain} in the United States`;
  const lines = list.map((service) => {
    const best = bestFor(service, keywords);
    return best ? `${service}: position ${best.position} for "${best.keyword}" (${best.url})` : `${service}: no ranking found`;
  });
  const ranked = lines.filter((l) => !l.endsWith('no ranking found')).length;
  const summary = `${ranked} of ${list.length} services rank on Google for ${domain}, from its ${keywords.length} keywords with the most search visits in the United States`;
  const text = `${summary}\n${lines.join('\n')}\n\n${docText}`;
  return {
    docs: [{ kind: 'search', url: RANKINGS_SOURCE_URL, title, text }],
    measured: { field: 'search_rankings', value: [summary, ...lines], url: RANKINGS_SOURCE_URL, quote: summary },
    checked: [],
  };
}
