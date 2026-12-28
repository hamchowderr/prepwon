import { betterVersion, funnelNumbersFor, type IndustryMatch, type Lever, likelyPushbacks, type NumberKey, pastCustomers, pickQuestions, type Problem, publishedValues, type Report, type ReportFact, type ServiceOption, STAGE_INFO, stageFor, stageOfProblems, type UsualValues, weakestStage, WHO_ELSE, WORK_STAGES, worksheet } from '@prepwon/domain';
import type { CompanyContextType, EnrichmentResult } from '@prepwon/research';

import { FIELD_LABELS, REPORT_CHECKLIST } from './plan.ts';

/**
 * Usual numbers for an industry, from the org's playbook library. Every value
 * is an estimate to replace with what the owner says on the call.
 */
export interface Playbook {
  name: string;
  /** The library industry it was copied from, and the kind of business within it, by id. Null for the org's own. */
  templateId?: string | null;
  kind?: string | null;
  /** A null number is one nobody publishes. */
  values: UsualValues;
  /** The page each number was published on. A lever without one is an estimate, a count, or the org's own number. */
  sources?: Partial<Record<NumberKey, string | null>>;
  /** The kind of business these numbers are for, when the industry covers several. */
  variant?: string | null;
  /** How to ask which kinds the business does, when that is not clear. */
  askFirst?: string | null;
  /** Each lever's usual lift from a fix, as a fraction. Missing levers use 0.1. */
  lifts?: Partial<Record<Lever, number>>;
}

/**
 * Finds the org's playbook for an industry (or null) and the services it sells.
 * With `siteText` it works out which kind of business this is; with `variant` it
 * uses the one a saved report names.
 */
export type FindPlaybook = (orgId: string, industry: string | null, kind?: { siteText: string } | { variant: string | null }) => Promise<{ playbook: Playbook | null; services: ServiceOption[] }>;

export type { Report, ServiceOption };

export interface ReportInput {
  prospect: Report['prospect'];
  research: { company: CompanyContextType; enrichments: Record<string, EnrichmentResult>; unknown?: { field: string; reason: string; checked?: string }[]; yearsInBusiness?: number | null } | null;
  problems: Problem[];
  playbook: Playbook | null;
  services?: ServiceOption[];
  /** The shared library's talk for the industry, or null when it has none. */
  industry?: IndustryMatch | null;
  notes: string[];
}

const text = (v: EnrichmentResult['value'] | undefined) => (v === undefined ? null : Array.isArray(v) ? v.join(', ') : String(v));

/** What a service costs to begin: nothing when it is only monthly, last when it has no price. */
const startsAt = (s: ServiceOption) => s.price ?? (s.monthly == null ? Infinity : 0);

/** Builds the report in code: the research's facts, the checked problems, where to look first, and the numbers to confirm. */
export function buildReport({ prospect, research, problems, playbook, services = [], industry = null, notes }: ReportInput): Report {
  const enrichments = research?.enrichments ?? {};
  const facts: ReportFact[] = REPORT_CHECKLIST.flatMap((f) => {
    const r = enrichments[f.name];
    if (!r || f.name === 'industry_problems') return [];
    const first = r.corroboration?.evidence[0];
    return [{ field: f.name, label: FIELD_LABELS[f.name]!, value: r.value, source: r.source ?? first?.source_url ?? null, quote: first?.exact_text ?? null }];
  });
  const missing = research ? REPORT_CHECKLIST.filter((f) => !enrichments[f.name]) : [];
  const notFound = missing.map((f) => f.displayName);
  const openQuestions = missing.map((f) => {
    const u = research?.unknown?.find((x) => x.field === f.name);
    return { field: f.name, label: f.displayName, question: u?.reason || f.ask, checked: u?.checked ?? null };
  });
  if (!prospect.website) openQuestions.unshift({ field: 'website', label: 'Website', question: 'What is the address of your business website?', checked: null });

  const usual = playbook && publishedValues(playbook.values);
  const years = research?.yearsInBusiness ?? null;
  // How many people a win-back could reach, beside the years it rests on.
  const perYear = (usual?.leads ?? 0) * (usual?.conv ?? 0);
  const past = years === null ? null : pastCustomers({ years, customersPerYear: perYear });
  const age = facts.find((f) => f.field === 'years_in_business');
  if (past && age) {
    const n = (x: number) => Math.round(x).toLocaleString('en-US');
    age.value = [...[age.value].flat().map(String), `Estimate: about ${n(past.low)} to ${n(past.high)} past customers, from ${years} ${years === 1 ? 'year' : 'years'} and up to ${n(perYear)} customers a year in your ${playbook!.name} playbook`];
  }

  // The org's own playbook has no library numbers behind it; without one, the industry's are used.
  const library = playbook ? { playbookId: playbook.templateId ?? null, kind: playbook.kind ?? null } : { playbookId: industry?.id ?? null, kind: industry?.kind ?? null };
  const numbers = library.playbookId === null ? null : funnelNumbersFor(library.playbookId, library.kind);
  const pointed = stageOfProblems(problems);
  const stage = pointed ?? (numbers && weakestStage(numbers));
  const focus: Report['focus'] = stage && { lever: STAGE_INFO[stage].levers[0], stage, name: STAGE_INFO[stage].name, from: pointed ? 'problems' : 'usual', playbook: playbook?.name ?? null };
  const order = (p: Problem) => {
    const at = stageFor(p.lever, p.stage);
    return at === stage ? -1 : at ? WORK_STAGES.indexOf(at) : WORK_STAGES.length;
  };
  const sorted = [...problems].sort((a, b) => order(a) - order(b));

  const company = research?.company;
  return {
    version: 1,
    prospect,
    company: {
      name: company?.companyName || null,
      domain: company?.domain || null,
      description: text(enrichments.company_description?.value) ?? (company?.description || null),
    },
    industry: text(enrichments.industry?.value),
    facts,
    yearsInBusiness: years,
    notFound,
    openQuestions,
    problems: sorted,
    focus,
    variant: playbook?.variant ?? null,
    askFirst: playbook?.askFirst ?? null,
    whoElse: { ask: WHO_ELSE.ask, why: WHO_ELSE.why },
    pushbacks: likelyPushbacks(facts, industry?.talk.putsOff),
    better: betterVersion({ business: company?.companyName || company?.domain || null, problems: sorted, lever: focus?.lever ?? null, services }),
    ...(industry && { questions: pickQuestions(industry, sorted), talk: { words: industry.talk.words, putsOff: industry.talk.putsOff } }),
    fixes: stage
      ? services.filter((x) => STAGE_INFO[stage].levers.includes(x.lever)).sort((a, b) => startsAt(a) - startsAt(b) || a.name.localeCompare(b.name))
      : [],
    worksheet: worksheet({ ...library, ...(playbook && { values: playbook.values, sources: playbook.sources }), facts }),
    notes,
  };
}
