import { BASE_INFO, LEVER_INFO, LEVERS, NUMBER_KEYS, type NumberKey, type Lever, liftGain, type Problem, type Report, type ReportFact, type ServiceOption, type Values, weakestLever } from '@prepwon/domain';
import type { CompanyContextType, EnrichmentResult } from '@prepwon/research';

import { FIELD_LABELS, REPORT_CHECKLIST } from './plan.ts';

/**
 * Usual numbers for an industry, from the org's playbook library. Every value
 * is an estimate to replace with what the owner says on the call.
 */
export interface Playbook {
  name: string;
  values: Values;
  /** Each lever's usual lift from a fix, as a fraction. Missing levers use 0.1. */
  lifts?: Partial<Record<Lever, number>>;
  /** Where the numbers came from. */
  source: string;
}

/** Finds the org's playbook for an industry (or null) and the services it sells. */
export type FindPlaybook = (orgId: string, industry: string | null) => Promise<{ playbook: Playbook | null; services: ServiceOption[] }>;

export type { Report, ReportFact, ServiceOption };

const QUESTIONS: Record<NumberKey, string> = {
  leads: 'About how many enquiries do you get in a month?',
  conv: 'Out of ten enquiries, how many become customers?',
  tx: 'How many times does a customer buy from you in a year?',
  sale: 'What does a typical sale come to?',
  margin: 'What share of a sale do you keep after costs?',
  existing: 'How many customers do you have today who keep buying from you?',
  stay: 'Out of ten customers, how many are still with you a year later?',
};

export interface ReportInput {
  prospect: Report['prospect'];
  research: { company: CompanyContextType; enrichments: Record<string, EnrichmentResult>; unknown?: { field: string; reason: string; checked?: string }[] } | null;
  problems: Problem[];
  playbook: Playbook | null;
  services?: ServiceOption[];
  notes: string[];
}

const text = (v: EnrichmentResult['value'] | undefined) => (v === undefined ? null : Array.isArray(v) ? v.join(', ') : String(v));

/** Builds the report in code: the research's facts, the checked problems, and the formula's focus. */
export function buildReport({ prospect, research, problems, playbook, services = [], notes }: ReportInput): Report {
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

  const focusLever = playbook ? weakestLever(playbook.values, playbook.lifts) : null;
  const focus =
    playbook && focusLever
      ? {
          lever: focusLever,
          name: LEVER_INFO[focusLever].name,
          gain: Math.round(liftGain(playbook.values, focusLever, playbook.lifts?.[focusLever] ?? 0.1)),
          playbook: playbook.name,
          source: playbook.source,
        }
      : null;
  const order = (p: Problem) => (p.lever === focusLever ? -1 : LEVERS.indexOf(p.lever));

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
    notFound,
    openQuestions,
    problems: [...problems].sort((a, b) => order(a) - order(b)),
    focus,
    fixes: focusLever
      ? services.filter((x) => x.lever === focusLever).sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || a.name.localeCompare(b.name))
      : [],
    numbersToAsk: NUMBER_KEYS.map((lever) => ({ lever, name: { ...LEVER_INFO, ...BASE_INFO }[lever].name, question: QUESTIONS[lever] })),
    notes,
  };
}
