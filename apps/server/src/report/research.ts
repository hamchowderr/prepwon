import type { Mastra } from '@mastra/core';
import { createStep, createWorkflow } from '@mastra/core/workflows';
import { matchPlaybook, PLAYBOOK_TEMPLATES, type ReportStep } from '@prepwon/domain';
import { firecrawlSources, freshSources, gather, type Gathered, mapPack, type Sources, searchRankings } from '@prepwon/research';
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
 * Adds where each found service comes up on Google (`search_rankings`) and on
 * Maps (`map_pack`) to the research, in code. With no services found, no call
 * is made and both items keep their question.
 */
export async function withRankings(research: ReportResearch, sources: Sources): Promise<ReportResearch> {
  const found = research.enrichments.services?.value;
  const services = Array.isArray(found) ? found : typeof found === 'string' ? found.split(';') : [];
  const [rankings, pack] = await Promise.all([searchRankings(research.company.domain, services, sources), mapPack(research.place, services, sources)]);
  return withMeasured(withMeasured(research, 'search_rankings', rankings), 'map_pack', pack);
}

/** The research with one item filled in from its measurement, or left as a question with what was checked. */
function withMeasured(research: ReportResearch, field: string, { measured, checked }: Awaited<ReturnType<typeof mapPack>>): ReportResearch {
  const unknown = research.unknown.filter((u) => u.field !== field);
  if (!measured) return { ...research, unknown: [...unknown, { field, reason: REPORT_CHECKLIST.find((f) => f.name === field)!.ask, checked: checked[0] }] };
  const { value, url, quote } = measured;
  return {
    ...research,
    unknown,
    enrichments: {
      ...research.enrichments,
      [field]: { field, value, confidence: 1, source: url, corroboration: { evidence: [{ value, source_url: url, exact_text: quote, confidence: 1 }], sources_agree: true } },
    },
  };
}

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
