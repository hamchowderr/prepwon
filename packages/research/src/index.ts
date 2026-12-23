/**
 * `@prepwon/research`: the enrichment engine. From a contact email and a
 * research plan to evidence-backed field values, through the `enrichRow`
 * Mastra workflow and the Firecrawl tools.
 */
import { Mastra } from '@mastra/core';
import { InMemoryStore, type MastraCompositeStore } from '@mastra/core/storage';

import { browserAgent } from './agents/browser.ts';
import { identifyAgent } from './agents/identify.ts';
import { researchAgent } from './agents/research.ts';
import { enrichRowWorkflow } from './enrich-row.ts';
import { evidenceSupportClassifier } from './evidence-support.ts';

/** The agents `enrichRow` reads from its Mastra instance, under these keys. */
export const researchAgents = {
  browser: browserAgent,
  identify: identifyAgent,
  research: researchAgent,
};

/** The workflows of the engine, under the key callers run them by. */
export const researchWorkflows = { enrichRow: enrichRowWorkflow };

/** The classifiers `enrichRow` reads from its Mastra instance, under these keys. */
export const researchClassifiers = { evidenceSupport: evidenceSupportClassifier };

export interface ResearchMastraOptions {
  /**
   * Storage for workflow snapshots and the browser agent's memory thread.
   * Default: an in-memory store, which keeps nothing past the process.
   */
  storage?: MastraCompositeStore;
}

/**
 * A Mastra instance with the engine's agents, workflow and classifier
 * registered. A server that has its own Mastra instance registers
 * {@link researchAgents}, {@link researchWorkflows} and
 * {@link researchClassifiers} on it instead.
 */
export function createResearchMastra({ storage }: ResearchMastraOptions = {}) {
  return new Mastra({
    storage: storage ?? new InMemoryStore(),
    agents: researchAgents,
    workflows: researchWorkflows,
    classifiers: researchClassifiers,
  });
}

export { enrichRowWorkflow } from './enrich-row.ts';
export type {
  EnrichRowStreamEvent,
  EvidenceEvent,
  GroupCompleteEvent,
  GroupStartEvent,
  PageReadEvent,
} from './enrich-row.ts';
export { checkEvidenceSupport, createEvidenceSupportClassifier, evidenceCheckConfig } from './evidence-support.ts';
export { checkFindings, toEnrichments, unsupportedFinding, type GroupResult } from './mappers.ts';
export { readUrlsFromToolResult } from './read-urls.ts';
export * from './schemas.ts';
export { BLOCKED_DOMAINS_LABEL, isBlockedUrl } from './tools/filters.ts';
export { firecrawlAgentTool } from './tools/firecrawl-agent.ts';
export { firecrawlClient, isFirecrawlProgressEvent, withFirecrawlRetry, type FirecrawlProgressEvent } from './tools/firecrawl-client.ts';
export { mapTool, scrapeTool, searchTool } from './tools/firecrawl.ts';
export {
  gather,
  hostOf,
  listingLocation,
  nameFromTitle,
  pickListing,
  pickPages,
  recordText,
  recordsOf,
  sameName,
  type Doc,
  type DocKind,
  type GatherOptions,
  type Gathered,
} from './fixed/gather.ts';
export { firecrawlSources, freshSources, pageSpeedMobile, probeLink, type LinkResult, type Page, type PhoneSpeed, type SearchOptions, type Sources } from './fixed/sources.ts';
export { ADS_ASK, adCount, adsLines, googleAds, type AdsResult } from './fixed/google-ads.ts';
export { bestFor, rankedKeywords, searchRankings, type RankedKeyword, type RankingsResult } from './fixed/search-rankings.ts';
export { checkSite, linkState, pickActionLinks, type ActionLink, type Measured, type SiteCheck } from './fixed/site-check.ts';
