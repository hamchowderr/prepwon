/**
 * Finds candidates for the library's funnel figures: one industry at a time, it
 * searches for each figure and lists the sentences that give one, with their
 * pages. A person opens the page and decides; nothing here writes the library.
 */
import { type Figure, FUNNEL_STAGES, funnelNumbersFor, needsRecheck, PLAYBOOK_TEMPLATES } from '@prepwon/domain';

import type { Page, Sources } from './fixed/sources.ts';

interface Field {
  name: string;
  /** Searched as "<industry> <query>". */
  query: string;
  /** The sentence must say one of these beside the figure. */
  words: RegExp;
  figure: RegExp;
}

const PERCENT = /\d(?:\.\d+)?\s?(?:%|percent)/i;
const DOLLARS = /\$\s?\d/;
const COUNT = /\d/;

const FIELDS: Field[] = [
  { name: 'Reached', query: 'missed calls answer rate benchmark percent of calls answered', words: /answer|missed call|contact rate/i, figure: PERCENT },
  { name: 'Booked', query: 'lead to appointment booking rate benchmark', words: /book|appointment|schedul/i, figure: PERCENT },
  { name: 'Showed', query: 'no-show rate cancellation rate benchmark', words: /no.?show|show rate|cancel/i, figure: PERCENT },
  { name: 'Closed', query: 'average close rate benchmark survey', words: /clos(?:e|ing)|conver|win rate|accept/i, figure: PERCENT },
  { name: 'Sale value', query: 'average cost by service type', words: /average|typical|range|cost/i, figure: DOLLARS },
  { name: 'Purchases a year', query: 'average visits per customer per year', words: /(?:per|a|each) year|annual/i, figure: COUNT },
  { name: 'Years kept', query: 'customer retention rate churn average customer lifespan', words: /retention|retain|churn|attrition|stay/i, figure: /\d(?:\.\d+)?\s?(?:%|percent|years?)/i },
  { name: 'Cost per lead', query: 'average cost per lead benchmark', words: /per lead|cpl/i, figure: DOLLARS },
  { name: 'Cost to win', query: 'customer acquisition cost average', words: /acqui|\bcac\b/i, figure: /\$\s?\d|\d\s?%/ },
  { name: 'Marketing share', query: 'marketing budget percent of revenue survey', words: /marketing|advertising/i, figure: PERCENT },
  { name: 'List response', query: 'past customer reactivation campaign response rate', words: /respon|reactivat|win.?back/i, figure: PERCENT },
  { name: 'Revenue per employee', query: 'average revenue per employee', words: /per (?:employee|technician|staff)/i, figure: DOLLARS },
];

export interface Candidate {
  field: string;
  sentence: string;
  url: string;
}

const PAGES_PER_FIELD = 5;
const SENTENCES_PER_PAGE = 3;
const LONGEST_SENTENCE = 300;

/** Markdown down to its words, one entry per sentence, list item or table row. */
const sentences = (markdown: string) =>
  markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .split(/\n+|(?<=[.!?])\s+(?=[A-Z])/)
    .map((s) => s.replace(/\*+|__/g, '').replace(/[#>`|]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((s) => s.length <= LONGEST_SENTENCE);

function fromPage(field: Field, page: Page): Candidate[] {
  const found = sentences(page.markdown).filter((s) => field.words.test(s) && field.figure.test(s));
  return [...new Set(found)].slice(0, SENTENCES_PER_PAGE).map((sentence) => ({ field: field.name, sentence, url: page.url }));
}

/** Every candidate for one industry, in field order. */
export async function findCandidates(industry: string, search: Sources['search']): Promise<Candidate[]> {
  const perField = await Promise.all(
    FIELDS.map(async (field) => (await search(`${industry} ${field.query}`, { limit: PAGES_PER_FIELD })).flatMap((page) => fromPage(field, page))),
  );
  return perField.flat();
}

/** What the library holds for one industry now, one line each, saying which figures are due to be looked up again. */
function held(playbookId: string, thisYear: number): string[] {
  const numbers = funnelNumbersFor(playbookId, null)!;
  const line = (name: string, f: Figure | null) =>
    f ? `${name}: ${f.low === f.high ? f.low : `${f.low} to ${f.high}`} (${f.who}; ${f.sources.map((s) => `${s.publisher} ${s.year}`).join(', ')})${needsRecheck(f, thisYear) ? ' LOOK UP AGAIN' : ''}` : `${name}: not published`;
  return [
    ...FUNNEL_STAGES.map((s) => line(s, numbers.rates[s])),
    ...numbers.sales.map((s) => line(s.name, s)),
    line('Purchases a year', numbers.purchasesPerYear),
    line('Years kept', numbers.yearsKept),
    line('Cost per lead', numbers.costPerLead),
    line('Cost to win', numbers.costToWin),
    line('Marketing share', numbers.marketingShare),
    line('Cold list', numbers.listResponse.cold),
    line('Warm list', numbers.listResponse.warm),
    line('Revenue per employee', numbers.revenuePerEmployee),
  ];
}

/** The whole report for one industry, ready to print. */
export async function funnelResearch(playbookId: string, search: Sources['search'], thisYear: number): Promise<string> {
  const template = PLAYBOOK_TEMPLATES.find((p) => p.id === playbookId);
  if (!template) throw new Error(`Name one industry: ${PLAYBOOK_TEMPLATES.map((p) => p.id).join(', ')}`);
  const candidates = await findCandidates(template.name, search);
  return [
    `${template.name}: in the library`,
    ...held(playbookId, thisYear).map((l) => `  ${l}`),
    '',
    'Candidates to check on their pages',
    ...FIELDS.flatMap(({ name }) => {
      const found = candidates.filter((c) => c.field === name);
      return [`  ${name}`, ...(found.length ? found.map((c) => `    ${c.sentence}\n      ${c.url}`) : ['    Nothing found'])];
    }),
  ].join('\n');
}
