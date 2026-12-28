import { BASE_INFO, betterVersion, LEVER_INFO, LEVERS, type Lever, liftGain, likelyPushbacks, NUMBER_KEYS, NUMBER_QUESTIONS, type NumberKey, type Problem, publishedValues, hasFive, type IndustryMatch, pastCustomers, pickQuestions, type Report, type ReportFact, type ServiceOption, type UsualValues, weakestLever, WHO_ELSE } from '@prepwon/domain';
import type { CompanyContextType, EnrichmentResult } from '@prepwon/research';

import { FIELD_LABELS, REPORT_CHECKLIST } from './plan.ts';

/**
 * Usual numbers for an industry, from the org's playbook library. Every value
 * is an estimate to replace with what the owner says on the call.
 */
export interface Playbook {
  name: string;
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
  /** Where the numbers came from. */
  source: string;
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

/** Builds the report in code: the research's facts, the checked problems, and the formula's focus. */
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
  const values = usual && hasFive(usual) ? usual : null;
  const years = research?.yearsInBusiness ?? null;
  // How many people a win-back could reach, beside the years it rests on.
  const perYear = (usual?.leads ?? 0) * (usual?.conv ?? 0);
  const past = years === null ? null : pastCustomers({ years, customersPerYear: perYear });
  const age = facts.find((f) => f.field === 'years_in_business');
  if (past && age) {
    const n = (x: number) => Math.round(x).toLocaleString('en-US');
    age.value = [...[age.value].flat().map(String), `Estimate: about ${n(past.low)} to ${n(past.high)} past customers, from ${years} ${years === 1 ? 'year' : 'years'} and up to ${n(perYear)} customers a year in your ${playbook!.name} playbook`];
  }
  // The formula multiplies the five, so an unpublished one changes the size of every gain but not which is largest.
  const focusLever = usual ? weakestLever({ leads: 1, conv: 1, tx: 1, sale: 1, margin: 1, ...usual }, playbook.lifts) : null;
  const focus =
    playbook && focusLever
      ? {
          lever: focusLever,
          name: LEVER_INFO[focusLever].name,
          gain: values && Math.round(liftGain(values, focusLever, playbook.lifts?.[focusLever] ?? 0.1)),
          playbook: playbook.name,
          source: playbook.source,
        }
      : null;
  const order = (p: Problem) => (p.lever === focusLever ? -1 : LEVERS.indexOf(p.lever));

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
    better: betterVersion({ business: company?.companyName || company?.domain || null, problems: sorted, lever: focusLever, services }),
    ...(industry && { questions: pickQuestions(industry, sorted), talk: { words: industry.talk.words, putsOff: industry.talk.putsOff } }),
    fixes: focusLever
      ? services.filter((x) => x.lever === focusLever).sort((a, b) => startsAt(a) - startsAt(b) || a.name.localeCompare(b.name))
      : [],
    numbersToAsk: NUMBER_KEYS.map((lever) => {
      const value = usual?.[lever] ?? null;
      const page = value === null ? null : playbook?.sources?.[lever];
      return { lever, name: { ...LEVER_INFO, ...BASE_INFO }[lever].name, question: NUMBER_QUESTIONS[lever], ...(playbook?.variant && { usual: value, ...(page && { usualSource: page }) }) };
    }),
    notes,
  };
}
