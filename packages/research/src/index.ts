/**
 * `@prepwon/research`: reads the sources every report uses, in fixed steps on
 * Firecrawl and Google's own APIs. No model runs here.
 */
export { firecrawlClient, withFirecrawlRetry } from './firecrawl-client.ts';
export type { CompanyContextType, EnrichmentResult } from './types.ts';
export { gather, type Doc, type Gathered } from './fixed/gather.ts';
export { firecrawlSources, freshSources, type SearchOptions, type Sources } from './fixed/sources.ts';
export { ADS_ASK } from './fixed/google-ads.ts';
export { mapPack, type Place } from './fixed/map-pack.ts';
export { searchRankings } from './fixed/search-rankings.ts';
