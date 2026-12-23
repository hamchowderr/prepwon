import type { Mastra } from '@mastra/core';
import { createStep, createWorkflow } from '@mastra/core/workflows';
import { matchPlaybook, PLAYBOOK_TEMPLATES, type ReportStep } from '@prepwon/domain';
import { firecrawlSources, freshSources, gather, type Gathered, type Sources, searchRankings } from '@prepwon/research';
import { z } from 'zod';

import { REPORT_CHECKLIST } from './plan.ts';
import { checklistPrompt, checklistSchema, citySearchTool, type ReportResearch, toResearch } from './checklist.ts';

/** The industry a site's text points to, from the shared library. */
export const industryOf = (siteText: string) => matchPlaybook(siteText, PLAYBOOK_TEMPLATES);

const siteText = (g: Gathered) =>
  g.docs
    .filter((d) => d.kind === 'site')
    .map((d) => `${d.title}\n${d.text.slice(0, 2000)}`)
    .join('\n');

export const ReportResearchInput = z.object({
  website: z.string().url(),
  /** Read every page again: the report was made before. */
  fresh: z.boolean().optional(),
});
const GatheredOutput = z.object({ gathered: z.custom<Gathered>(), industry: z.string().nullable(), fresh: z.boolean().optional() });

/**
 * The research for one report: fixed steps in code gather the same sources
 * every time, then one model step fills the checklist from them, with at most
 * {@link MAX_SEARCHES} web searches set to the business's city.
 */
export function createReportResearchWorkflow(sources: Sources = firecrawlSources()) {
  const sourcesFor = (fresh: boolean | undefined) => (fresh ? freshSources(sources) : sources);

  const gatherStep = createStep({
    id: 'gather-sources',
    inputSchema: ReportResearchInput,
    outputSchema: GatheredOutput,
    execute: async ({ inputData }) => {
      const gathered = await gather(inputData.website, sourcesFor(inputData.fresh), { directoriesFor: (text) => industryOf(text)?.directories ?? [] });
      return { gathered, industry: industryOf(siteText(gathered))?.name ?? null, fresh: inputData.fresh };
    },
  });

  const fillStep = createStep({
    id: 'fill-checklist',
    inputSchema: GatheredOutput,
    outputSchema: z.custom<ReportResearch>(),
    execute: async ({ inputData: { gathered, industry, fresh }, mastra }) => {
      const docs = [...gathered.docs];
      const res = await mastra.getAgent('reportChecklist').generate(checklistPrompt(gathered, industry), {
        toolsets: { report: { search: citySearchTool(sourcesFor(fresh), gathered, docs) } },
        structuredOutput: { schema: checklistSchema },
        maxSteps: 6,
      });
      return { ...toResearch(checklistSchema.parse(res.object), gathered, docs), siteText: siteText(gathered) };
    },
  });

  const rankingsStep = createStep({
    id: 'search-rankings',
    inputSchema: z.custom<ReportResearch>(),
    outputSchema: z.custom<ReportResearch>(),
    execute: async ({ inputData }) => withRankings(inputData, sources),
  });

  return createWorkflow({ id: 'reportResearch', inputSchema: ReportResearchInput, outputSchema: z.custom<ReportResearch>() })
    .then(gatherStep)
    .then(fillStep)
    .then(rankingsStep)
    .commit();
}

/**
 * Adds each found service's Google ranking (`search_rankings`) to the research,
 * in code. With no services found, no call is made and the item keeps its question.
 */
export async function withRankings(research: ReportResearch, sources: Sources): Promise<ReportResearch> {
  const found = research.enrichments.services?.value;
  const services = Array.isArray(found) ? found : typeof found === 'string' ? found.split(';') : [];
  const r = await searchRankings(research.company.domain, services, sources);
  const unknown = research.unknown.filter((u) => u.field !== 'search_rankings');
  if (!r.measured) return { ...research, unknown: [...unknown, { field: 'search_rankings', reason: SEARCH_RANKINGS_ASK, checked: r.checked[0] }] };
  const value = r.measured.value as string[];
  return {
    ...research,
    unknown,
    enrichments: {
      ...research.enrichments,
      search_rankings: {
        field: 'search_rankings',
        value,
        confidence: 1,
        source: r.measured.url,
        corroboration: { evidence: [{ value, source_url: r.measured.url, exact_text: r.measured.quote, confidence: 1 }], sources_agree: true },
      },
    },
  };
}

const SEARCH_RANKINGS_ASK = REPORT_CHECKLIST.find((f) => f.name === 'search_rankings')!.ask;

/**
 * Runs the research for one business. `runId` is fixed per booking run, so a
 * restarted booking step reuses research that already finished. `onStep` hears
 * each step as it starts.
 */
export type Research = (mastra: Mastra, input: z.infer<typeof ReportResearchInput>, runId: string, onStep?: (step: ReportStep) => void) => Promise<ReportResearch>;

const STEPS: Record<string, ReportStep> = { 'gather-sources': 'read', 'fill-checklist': 'answer', 'search-rankings': 'rankings' };

export const runReportResearch: Research = async (mastra, input, runId, onStep) => {
  const workflow = mastra.getWorkflow('reportResearch');
  const earlier = await workflow.getWorkflowRunById(runId, { fields: ['result'] });
  if (earlier?.status === 'success' && earlier.result) return earlier.result as ReportResearch;
  const run = await workflow.createRun({ runId });
  if (onStep) {
    run.watch((event) => {
      const step = event.type === 'workflow-step-start' ? STEPS[event.payload.id] : undefined;
      if (step) onStep(step);
    });
  }
  const result = await run.start({ inputData: input });
  if (result.status !== 'success') throw new Error(`Research ${result.status}`);
  return result.result as ReportResearch;
};
