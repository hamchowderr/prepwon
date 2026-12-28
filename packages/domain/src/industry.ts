/**
 * What a rep should know about an industry before the call: its usual problems,
 * the question that checks each one, the words owners use and what puts them off.
 * The text lives in `industry-talk.ts`, by playbook id. Browser-safe.
 */
import type { CapacityUnit } from './capacity.ts'
import { type Comparison, comparisonsFor } from './comparisons.ts'
import { INDUSTRY_TALK } from './industry-talk.ts'
import type { FixStage, Lever, PlaybookValues } from './levers.ts'
import { matchPlaybook, PLAYBOOK_TEMPLATES } from './library.ts'
import type { Problem, Report, ReportQuestion } from './report.ts'
import { mixQuestion, pickVariant } from './variants.ts'

/** What an owner with a problem tells a rep on a practice call. All of it is made up, and a report never shows it. */
export type OwnerScene = {
  /** What the owner asks for as the call opens. It is not the problem. */
  wants: string
  /** What happens day to day, told only when the rep asks about it. */
  day: string
  /** What they tried before, or worry about. */
  tried: string
  /** What else puts this owner off. */
  putsOff: string
  /** The owner's numbers a year and what they count as an enquiry, where the industry's own describe another kind of business. */
  numbers?: PlaybookValues & { counts: string }
}

/** Something that often goes wrong in an industry. It says nothing about one business until research or the owner confirms it. */
export type UsualProblem = {
  /** Unique within its industry. */
  id: string
  /** The part of the profit formula it affects. */
  stage: Lever | FixStage
  problem: string
  /** What on the website, reviews or job ads would point to it. Null when nothing can be seen from outside. */
  seen: string | null
  ask: string
  /** The variants it applies to, by id. Left out when it applies to all of them. */
  kinds?: string[]
  /** The variants it does not fit, by id. */
  except?: string[]
  /** The detail behind it, for the owner of a practice call. */
  scene?: OwnerScene
}

export type IndustryTalk = {
  /** The question that shows whether staff or capacity is the limit, asked before any about more enquiries. */
  limit: { ask: string; why: string }
  /** What the owner counts their room for more work in. */
  unit: CapacityUnit
  /** The unit of a variant the one above does not fit, by variant id. */
  units?: Record<string, CapacityUnit>
  /** The same question in the words of a variant the one above does not fit, by variant id. */
  limits?: Record<string, { ask: string; why: string }>
  /** The most common first. */
  problems: UsualProblem[]
  words: { word: string; means: string }[]
  putsOff: string[]
}

/** An industry's talk, with the kind of business this one is (a variant id), or the question that finds it, and the published numbers it can be held beside. */
export type IndustryMatch = { /** The playbook it was matched to, by id. */ id: string; talk: IndustryTalk; kind: string | null; mix: string | null; comparisons: Comparison[] }

/**
 * The talk for a researched industry, or null when the library has none. It reads
 * the shared library, not the org's copy, so playbooks copied earlier get it too.
 */
export function matchIndustry(industry: string | null, siteText = ''): IndustryMatch | null {
  const template = matchPlaybook(industry, PLAYBOOK_TEMPLATES)
  const talk = template && INDUSTRY_TALK[template.id]
  if (!talk) return null
  const variants = template.variants ?? []
  const kind = pickVariant(variants, industry, siteText)
  return { id: template.id, talk, kind: kind?.id ?? null, mix: kind ? null : mixQuestion(variants), comparisons: comparisonsFor(template.id, kind?.id ?? null) }
}

/** What a saved report's business can be compared on. Its kind is the one the report found, so no site text is needed. */
export function reportComparisons(report: Pick<Report, 'industry' | 'variant'>): Comparison[] {
  const template = matchPlaybook(report.industry, PLAYBOOK_TEMPLATES)
  if (!template) return []
  const variants = template.variants ?? []
  const kind = variants.find((v) => v.name === report.variant) ?? pickVariant(variants, report.industry, '')
  return comparisonsFor(template.id, kind?.id ?? null)
}

/** What this business counts its room for more work in. */
export const unitOf = ({ talk, kind }: IndustryMatch): CapacityUnit => (kind !== null && talk.units?.[kind]) || talk.unit

export const MAX_QUESTIONS = 5

/**
 * The questions to open the call with: how the work splits when that is unclear,
 * then whether staff or capacity is the limit, then the problems the research
 * found evidence for (this business's own first), then the usual ones for its kind and its industry.
 */
export function pickQuestions({ talk, kind, mix }: Omit<IndustryMatch, 'comparisons' | 'id'>, found: Problem[]): ReportQuestion[] {
  const evidence = [...found.filter((p) => p.basis === 'business'), ...found.filter((p) => p.basis !== 'business')]
  const asked = new Set(evidence.map((p) => p.usual))
  const left = talk.problems.filter((p) => !asked.has(p.id) && !(kind !== null && p.except?.includes(kind)))
  // What only this kind of business has comes before what the whole industry shares.
  const usual = [...left.filter((p) => kind !== null && p.kinds?.includes(kind)), ...left.filter((p) => !p.kinds)]
  const all: ReportQuestion[] = [
    ...(mix ? [{ from: 'mix' as const, ask: mix, why: 'Their site does not show which is most of the work, and the usual numbers differ for each.' }] : []),
    { from: 'limit', ...((kind !== null && talk.limits?.[kind]) || talk.limit) },
    ...evidence.map((p) => ({ from: 'research' as const, ask: p.ask, why: p.problem })),
    ...usual.map((p) => ({ from: 'usual' as const, ask: p.ask, why: p.problem })),
  ]
  return all.slice(0, MAX_QUESTIONS)
}
