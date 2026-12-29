/**
 * What an earlier call with the same prospect settled, for the next call's
 * report: it opens with this, and asks nothing the owner already answered.
 * Browser-safe: no Node imports.
 */
import type { SaidFunnel } from './call-funnel.ts'
import { BASE_INFO, LEVER_INFO, NUMBER_KEYS, type NumberKey } from './levers.ts'
import type { YesStep } from './after-yes.ts'
import type { HeardLast } from './recap.ts'
import type { Report } from './report.ts'

/** A question from a report that the owner answered on the call, and what they said. */
export type Answered = { question: string; answer: string }

export type LastCall = {
  bookingId: string
  at: string
  goal: string | null
  agreed: string[]
  /** What the call left open. */
  open: string[]
  /** The numbers they gave on any earlier call, the newest of each. */
  numbers: { key: NumberKey; value: number; quote: string; /** When that call was. */ on: string }[]
  /** Their funnel from any earlier call, the newest of each part. Left out when none was said. */
  funnel?: SaidFunnel
  /** What has to happen on their side between a yes and starting, from the newest call that said. Left out when none did. */
  afterYes?: YesStep[]
  /** The report questions they answered on any earlier call. */
  answered: Answered[]
  /** Usual problems those questions were about, by id, because the next report may word the question differently. */
  settled: string[]
  /** What the owner said on that call itself, to say back to them. */
  heard?: HeardLast
  /** The page sent after the call; null when none was sent. */
  page: { opens: number; lastOpenedAt: string | null; acceptedBy: string | null } | null
}

export const NUMBER_NAMES = Object.fromEntries(NUMBER_KEYS.map((k) => [k, { ...LEVER_INFO, ...BASE_INFO }[k].name.replace(/ \w/g, (c) => c.toUpperCase())])) as Record<NumberKey, string>

/** What became of the page sent after the call, in one line. */
export function pageLine(page: NonNullable<LastCall['page']>): string {
  if (page.acceptedBy) return `${page.acceptedBy} accepted your page.`
  if (page.opens === 0) return 'Your page has not been opened.'
  return `Your page was opened ${page.opens === 1 ? 'once' : `${page.opens} times`}.`
}

/** Every question a report puts to the owner, besides the numbers. */
export function reportQuestions(report: Report): string[] {
  const asks = [...(report.questions ?? []).map((q) => q.ask), report.askFirst, report.whoElse?.ask, report.tried?.ask, ...(report.problems ?? []).map((p) => p.ask), ...(report.openQuestions ?? []).map((q) => q.question)]
  return [...new Set(asks.filter((q): q is string => !!q))]
}

/** The usual problems, by id, whose question the owner answered. */
export function settledProblems(report: Report, answered: Answered[]): string[] {
  const asked = new Set(answered.map((a) => a.question))
  return (report.problems ?? []).flatMap((p) => (p.usual && asked.has(p.ask) ? [p.usual] : []))
}

/** The report without the questions and numbers an earlier call already answered. */
export function withoutAnswered(report: Report, last: Pick<LastCall, 'numbers' | 'answered' | 'settled' | 'funnel'>): Report {
  const known = new Set<string>([...last.numbers.map((n) => n.key), ...Object.keys(last.funnel ?? {})])
  const done = new Set(last.answered.map((a) => a.question))
  for (const p of report.problems ?? []) if (p.usual && last.settled.includes(p.usual)) done.add(p.ask)
  return {
    ...report,
    ...(report.questions && { questions: report.questions.filter((q) => !done.has(q.ask)) }),
    askFirst: report.askFirst && done.has(report.askFirst) ? null : report.askFirst,
    ...(report.whoElse && done.has(report.whoElse.ask) && { whoElse: null }),
    ...(report.tried && done.has(report.tried.ask) && { tried: null }),
    ...(report.openQuestions && { openQuestions: report.openQuestions.filter((q) => !done.has(q.question)) }),
    problems: (report.problems ?? []).filter((p) => !done.has(p.ask)),
    ...(report.worksheet && { worksheet: { ...report.worksheet, rows: report.worksheet.rows.filter((n) => !known.has(n.key) && !done.has(n.question)) } }),
    ...(report.numbersToAsk && { numbersToAsk: report.numbersToAsk.filter((n) => !known.has(n.lever) && !done.has(n.question)) }),
  }
}

/** Whether two website addresses are the same business's: the same host, and the same page when both name one, as on a social network. */
export function sameWebsite(a: string | null | undefined, b: string | null | undefined): boolean {
  const [x, y] = [a, b].map((v) => {
    try {
      const u = new URL(/^https?:/i.test(v ?? '') ? v! : `https://${v ?? ''}`)
      return { host: u.hostname.toLowerCase().replace(/^www\./, ''), path: u.pathname.replace(/\/+$/, '').toLowerCase() }
    } catch {
      return null
    }
  })
  return !!x && !!y && x.host === y.host && (x.path === y.path || !x.path || !y.path)
}
