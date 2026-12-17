import { LEVER_INFO, LEVERS, type Lever, liftGain, type Values, weakestLever } from '@prepwon/domain';
import type { CompanyContextType, EnrichmentResult } from '@prepwon/research';

import { FIELD_LABELS, REPORT_CHECKLIST } from './plan.ts';
import type { Problem } from './problems.ts';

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

/** A service the org sells, with its own price (null until set). */
export interface ServiceOption {
  id: string;
  name: string;
  lever: Lever;
  price: number | null;
}

/** Finds the org's playbook for an industry (or null) and the services it sells. */
export type FindPlaybook = (orgId: string, industry: string | null) => Promise<{ playbook: Playbook | null; services: ServiceOption[] }>;

export interface ReportFact {
  field: string;
  label: string;
  value: string | number | boolean | string[];
  source: string | null;
  quote: string | null;
}

export interface Report {
  version: 1;
  prospect: { name: string; email: string; website: string };
  company: { name: string | null; domain: string | null; description: string | null };
  industry: string | null;
  facts: ReportFact[];
  /** Fields the research found nothing for. */
  notFound: string[];
  /** A question for the call for each field the research found nothing for, with what was checked. */
  openQuestions: { field: string; label: string; question: string; checked: string | null }[];
  /** Likely problems to confirm on the call, the focus lever's first. */
  problems: Problem[];
  /**
   * Where the profit formula says to start, from the playbook's usual numbers.
   * Null without a playbook for the industry. `gain` is an estimate a year.
   */
  focus: { lever: Lever; name: string; gain: number; playbook: string; source: string } | null;
  /**
   * The org's services that work on the focus lever, cheapest first, to weigh
   * once the call confirms the problem. Empty without a focus.
   */
  fixes: ServiceOption[];
  /** The numbers to ask for, so the formula can run on what the owner says. */
  numbersToAsk: { lever: Lever; name: string; question: string }[];
  /** What went wrong while making the report, in plain words. */
  notes: string[];
}

const QUESTIONS: Record<Lever, string> = {
  leads: 'About how many enquiries do you get in a month?',
  conv: 'Out of ten enquiries, how many become customers?',
  tx: 'How many times does a customer buy from you in a year?',
  sale: 'What does a typical sale come to?',
  margin: 'What share of a sale do you keep after costs?',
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
    numbersToAsk: LEVERS.map((lever) => ({ lever, name: LEVER_INFO[lever].name, question: QUESTIONS[lever] })),
    notes,
  };
}
