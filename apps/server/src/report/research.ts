import type { Mastra } from '@mastra/core';
import { createStep, createWorkflow } from '@mastra/core/workflows';
import { matchPlaybook, PLAYBOOK_TEMPLATES } from '@prepwon/domain';
import { firecrawlSources, gather, type Gathered, type Sources } from '@prepwon/research';
import { z } from 'zod';

import { checklistPrompt, checklistSchema, citySearchTool, type ReportResearch, toResearch } from './checklist.ts';

/** The industry a site's text points to, from the shared library. */
export const industryOf = (siteText: string) => matchPlaybook(siteText, PLAYBOOK_TEMPLATES);

const siteText = (g: Gathered) =>
  g.docs
    .filter((d) => d.kind === 'site')
    .map((d) => `${d.title}\n${d.text.slice(0, 2000)}`)
    .join('\n');

export const ReportResearchInput = z.object({ website: z.string().url() });
const GatheredOutput = z.object({ gathered: z.custom<Gathered>(), industry: z.string().nullable() });

/**
 * The research for one report: fixed steps in code gather the same sources
 * every time, then one model step fills the checklist from them, with at most
 * {@link MAX_SEARCHES} web searches set to the business's city.
 */
export function createReportResearchWorkflow(sources: Sources = firecrawlSources()) {
  const gatherStep = createStep({
    id: 'gather-sources',
    inputSchema: ReportResearchInput,
    outputSchema: GatheredOutput,
    execute: async ({ inputData }) => {
      const gathered = await gather(inputData.website, sources, { directoriesFor: (text) => industryOf(text)?.directories ?? [] });
      return { gathered, industry: industryOf(siteText(gathered))?.name ?? null };
    },
  });

  const fillStep = createStep({
    id: 'fill-checklist',
    inputSchema: GatheredOutput,
    outputSchema: z.custom<ReportResearch>(),
    execute: async ({ inputData: { gathered, industry }, mastra }) => {
      const docs = [...gathered.docs];
      const res = await mastra.getAgent('reportChecklist').generate(checklistPrompt(gathered, industry), {
        toolsets: { report: { search: citySearchTool(sources, gathered, docs) } },
        structuredOutput: { schema: checklistSchema },
        maxSteps: 6,
      });
      return toResearch(checklistSchema.parse(res.object), gathered, docs);
    },
  });

  return createWorkflow({ id: 'reportResearch', inputSchema: ReportResearchInput, outputSchema: z.custom<ReportResearch>() })
    .then(gatherStep)
    .then(fillStep)
    .commit();
}

/**
 * Runs the research for one business. `runId` is fixed per booking run, so a
 * restarted booking step reuses research that already finished.
 */
export type Research = (mastra: Mastra, input: z.infer<typeof ReportResearchInput>, runId: string) => Promise<ReportResearch>;

export const runReportResearch: Research = async (mastra, input, runId) => {
  const workflow = mastra.getWorkflow('reportResearch');
  const earlier = await workflow.getWorkflowRunById(runId, { fields: ['result'] });
  if (earlier?.status === 'success' && earlier.result) return earlier.result as ReportResearch;
  const run = await workflow.createRun({ runId });
  const result = await run.start({ inputData: input });
  if (result.status !== 'success') throw new Error(`Research ${result.status}`);
  return result.result as ReportResearch;
};
