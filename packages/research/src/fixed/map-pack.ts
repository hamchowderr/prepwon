/**
 * Map pack position per service: where the business comes up when someone
 * searches Maps for each service in its city, the search centred on the
 * business. The first three places are the map pack Google shows above its
 * other results. Code only: the business is matched by its Maps ids.
 */
import { recordsOf } from './gather.ts';
import type { Measured } from './site-check.ts';
import type { Sources } from './sources.ts';

/** The places Google shows in the map pack. */
const PACK = 3;
/** The places one Maps search returns, 10 credits. */
const PAGE = 20;

/** The business's own Maps listing, to find it among other places. */
export interface Place {
  featureId: string;
  placeId: string | null;
  latitude: number | null;
  longitude: number | null;
  /** "City, ST", or null for a business that hides its address. */
  location: string | null;
}

export interface MapPackResult {
  measured: Measured | null;
  /** What could not be checked, in plain words; empty when it ran. */
  checked: string[];
}

const none = (why: string): MapPackResult => ({ measured: null, checked: [`Map pack: ${why}`] });

/** Each service's position on Maps, one search a service. Never throws: a search that failed is said so on its line. */
export async function mapPack(place: Place | undefined, services: string[], sources: Sources): Promise<MapPackResult> {
  const list = [...new Set(services.map((s) => s.trim()).filter(Boolean))];
  if (list.length === 0) return none('no services found to check');
  if (!place) return none('no Maps listing was found for this business');
  const { featureId, placeId, latitude, longitude, location } = place;
  const centred = latitude != null && longitude != null;
  if (!centred && !location) return none('the Maps listing shows no city to search from');

  const rows = await Promise.all(
    list.map(async (service) => {
      const query = location ? `${service} ${location}` : service;
      try {
        const data = await sources.run('firecrawl-maps', 'businesses/search', { query, include_opening_hours: false, ...(centred && { latitude, longitude }) });
        if (data == null) return { service, url: null, line: null, packed: false };
        const places = recordsOf(data).slice(0, PAGE);
        const at = places.findIndex((p) => p.feature_id === featureId || (!!placeId && p.place_id === placeId));
        const url = String((data as { source_url?: string }).source_url ?? `https://www.google.com/maps/search/${encodeURIComponent(query)}`);
        if (at < 0) return { service, url, line: `not in the top ${PAGE}`, packed: false };
        const packed = at < PACK;
        // The search lists a place first when its name matches the words searched, so its place may be lower for a customer.
        const lifted = ['exact', 'close'].includes(String(places[at]!.name_match));
        const notes = [packed && 'in the map pack', lifted && 'its name matches the search, so it may be lower'].filter(Boolean);
        return { service, url, line: `position ${at + 1}${notes.length ? ` (${notes.join('; ')})` : ''}`, packed };
      } catch (error) {
        console.warn(`[REPORT] Map pack search failed for "${query}": ${(error as Error).message}`);
        return { service, url: null, line: null, packed: false };
      }
    }),
  );
  const ran = rows.filter((r) => r.line);
  if (ran.length === 0) return none('could not be checked this time');
  const summary = `In the map pack (the top ${PACK} on Maps) for ${ran.filter((r) => r.packed).length} of ${ran.length} services${location ? ` in ${location}` : ''}. An estimate: Google changes the order by where the searcher stands`;
  const lines = rows.map((r) => `${r.service}: ${r.line ?? 'could not be checked this time'}`);
  return { measured: { field: 'map_pack', value: [summary, ...lines], url: ran[0]!.url!, quote: summary }, checked: [] };
}
