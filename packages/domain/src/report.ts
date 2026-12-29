/**
 * The pre-call report, as the booking workflow stores it in `reports.content`.
 * The server writes it; the app reads it.
 */
import type { FixStage } from './fix-rank.ts'
import type { Lever, NumberKey } from './levers.ts'
import type { Better } from './better.ts'
import type { LikelyPushback } from './likely-pushback.ts'
import type { Worksheet, WorkStage } from './worksheet.ts'

/** What a running report is doing, in order. */
export type ReportStep = 'read' | 'answer' | 'rankings' | 'problems'

/** What a report made again found that the one before did not (`found`), lost (`gone`) or measured differently, by label. */
export interface ReportChanges {
  /** When the run ended, ISO. */
  at: string
  found: string[]
  changed: string[]
  gone: string[]
}

/** A run with no step finished for this long was cut off, so it can be started again. */
export const RUN_STALLED_MS = 15 * 60 * 1000

/** A likely problem to confirm on the call, tied to a lever and a quote from the research. */
export interface Problem {
  lever: Lever
  /** The part of the business it sits in. Null when the lever has several and none fits; left out on older reports. */
  stage?: WorkStage | null
  problem: string
  quote: string
  source: string
  ask: string
  /** Where the quote came from: this business, or what is usual in its industry. */
  basis: 'business' | 'industry'
  /** The industry's usual problem it is an example of, by id. */
  usual?: string
}

/** One of the few questions to open the call with. Only one from 'research' rests on something found. */
export interface ReportQuestion {
  from: 'mix' | 'limit' | 'research' | 'usual'
  ask: string
  /** Why it is worth asking, in one or two sentences. */
  why: string
}

/** A service the org sells, with its own price (null until set). */
export interface ServiceOption {
  id: string
  name: string
  lever: Lever
  /** The part of the business it works on. Null for the org's own service. */
  stage?: FixStage | null
  /** The template it came from, null for the org's own. Left out on older reports, like `does`. */
  templateId?: string | null
  /** What it does for the client, in one sentence. */
  does?: string
  /** Paid once. */
  price: number | null
  /** Paid every month. Reports from before monthly prices have none. */
  monthly?: number | null
}

export interface ReportFact {
  field: string
  label: string
  value: string | number | boolean | string[]
  source: string | null
  quote: string | null
}

export interface Report {
  version: 1
  prospect: { name: string; email: string; website: string }
  company: { name: string | null; domain: string | null; description: string | null }
  industry: string | null
  facts: ReportFact[]
  /** Years in business, or null when no start year was found. Left out on older reports. */
  yearsInBusiness?: number | null
  /** Fields the research found nothing for. */
  notFound: string[]
  /** A question for the call for each field the research found nothing for, with what was checked. */
  openQuestions?: { field: string; label: string; question: string; checked: string | null }[]
  /** Likely problems to confirm on the call, the focus stage's first. */
  problems: Problem[]
  /**
   * Where to look first: the stage the problems point to, else the industry's weakest.
   * Null when there is neither. Older reports have no `stage` or `from`, and start on a lever.
   */
  focus: { lever: Lever; stage?: WorkStage; name: string; from?: 'problems' | 'usual'; playbook: string | null } | null
  /** The kind of business within the playbook's industry, by name, when the research shows which one it is. */
  variant?: string | null
  /** Asked before anything else: how the work splits, when the industry covers several businesses and the site does not show which. */
  askFirst?: string | null
  /** Up to five questions to open the call with. Left out when the library has none for the industry, and on older reports. */
  questions?: ReportQuestion[]
  /** The question about who else has a say. Null once an earlier call answered it, and left out on older reports. */
  whoElse?: { ask: string; why: string } | null
  /** The question about what they tried before. Null once an earlier call answered it, and left out on older reports. */
  tried?: { ask: string; why: string } | null
  /** The three pushbacks most likely from this business, each with its reason. Left out on older reports. */
  pushbacks?: LikelyPushback[]
  /** The before and after to show on the call. Null when no service fits, and left out on older reports. */
  better?: Better | null
  /** The words owners in this industry use, and what puts them off. */
  talk?: { words: { word: string; means: string }[]; putsOff: string[] }
  /**
   * The org's services that work on the focus, those on its own stage first and
   * then by what they win back, to weigh once the call confirms the problem. Empty without a focus.
   */
  fixes: ServiceOption[]
  /** The numbers to confirm on the call, and what an enquiry and a customer are worth on the usual ones. Left out on older reports, which have `numbersToAsk`. */
  worksheet?: Worksheet
  /** The numbers to ask for, on reports from before the worksheet. */
  numbersToAsk?: {
    lever: NumberKey
    name: string
    question: string
    /** The published number for this variant, or null when there is none. Left out when no variant was picked. */
    usual?: number | null
    /** The page that publishes `usual`. Left out when there is none, and on older reports. */
    usualSource?: string
  }[]
  /** What went wrong while making the report, in plain words. */
  notes: string[]
}

/** Every question a report asks to get a number. */
export const numberQuestions = (report: Pick<Report, 'worksheet' | 'numbersToAsk'>): string[] => (report.worksheet?.rows ?? report.numbersToAsk ?? []).map((n) => n.question)
