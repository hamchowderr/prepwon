/**
 * What a rep reads while the call goes on: the thing to ask now, as the live page
 * and the desktop window beside the meeting both show it, and the questions a rep
 * goes through alone when nothing is recorded. Browser-safe.
 */
import type { CallState, repView } from './call.ts'
import { fmt, money } from './format.ts'
import { LEVER_INFO, type Lever, LEVERS } from './levers.ts'
import { NUMBER_QUESTIONS } from './practice.ts'
import { numberQuestions, type Report } from './report.ts'
import { TRIED_BEFORE } from './tried-before.ts'
import { WHO_ELSE } from './who-else.ts'

/** Lever names as the app shows them. */
export const LEVER_NAMES: Record<Lever, string> = {
  leads: 'Leads',
  conv: 'Conversion',
  tx: 'Repeat Purchases',
  sale: 'Average Sale',
  margin: LEVER_INFO.margin.name,
}

type View = Pick<ReturnType<typeof repView>, 'pushback' | 'askNow' | 'recap' | 'opening' | 'askNext' | 'prospect' | 'gap' | 'board'>

export interface AskingNow {
  label: string
  /** What the owner just said, when this answers it. */
  said: string | null
  /** One question, or the few lines that open a call, each with its name. Empty while there is nothing to ask yet. */
  lines: { name: string | null; text: string }[]
  /** Why to ask it, or whose answer it is. */
  why: string | null
  /** What else could be asked in its place. */
  or: string[]
  /** What comes after it. */
  then: string | null
}

export const NOTHING_YET = 'The next question shows here once Prepwon hears the conversation.'

/** What to ask now. Something the owner just said, or time running out, comes before the opening, and the opening before the next question. */
export function askingNow(v: View): AskingNow {
  const next = v.askNext?.question ?? null
  if (v.pushback)
    return { label: `They Pushed Back · ${v.pushback.name}`, said: v.pushback.quote, lines: [{ name: null, text: v.pushback.ask }], why: v.pushback.team ? "Your team's answer" : null, or: [], then: next }
  if (v.askNow) return { label: `Ask Next · ${v.askNow.name}`, said: null, lines: [{ name: null, text: v.askNow.ask }], why: v.askNow.why, or: [], then: next }
  const opening = v.recap ?? v.opening
  if (opening) return { label: v.recap ? 'Go Over The Last Call' : 'Open The Call', said: null, lines: opening.map(({ name, line }) => ({ name, text: line })), why: null, or: [], then: next }
  if (!v.askNext) return { label: 'Ask Next', said: null, lines: [], why: null, or: [], then: null }
  return { label: 'Ask Next', said: null, lines: [{ name: null, text: v.askNext.question }], why: v.askNext.reason, or: v.askNext.alternates, then: null }
}

export type HandQuestion = { name: string; ask: string; why: string | null }

/** The parts of a report with questions in them. */
export type ReportQuestions = Pick<Report, 'askFirst' | 'questions' | 'problems' | 'worksheet' | 'numbersToAsk' | 'tried' | 'whoElse'>

/** The call's questions in the order to ask them, for a rep who goes through them alone. Without a report they are the ones every call needs. */
export function questionsByHand(s: Pick<CallState, 'opening' | 'recap'>, report: ReportQuestions | null): HandQuestion[] {
  const opening = s.recap?.length ? s.recap : (s.opening ?? [])
  // A report leaves one of these out once an earlier call answered it.
  const tried = report?.tried === undefined ? TRIED_BEFORE : report.tried
  const whoElse = report?.whoElse === undefined ? WHO_ELSE : report.whoElse
  const numbers = report ? numberQuestions(report) : LEVERS.map((l) => NUMBER_QUESTIONS[l])
  const all: HandQuestion[] = [
    ...opening.map(({ name, line }) => ({ name, ask: line, why: null })),
    ...(report?.askFirst ? [{ name: 'Ask First', ask: report.askFirst, why: null }] : []),
    ...(report?.questions ?? []).map(({ ask, why }) => ({ name: 'Open Up The Problem', ask, why })),
    ...(report?.problems ?? []).map(({ ask, problem }) => ({ name: 'Check A Likely Problem', ask, why: problem })),
    ...(tried ? [{ name: TRIED_BEFORE.name, ask: tried.ask, why: tried.why }] : []),
    ...numbers.map((ask) => ({ name: 'Get Their Numbers', ask, why: null })),
    ...(whoElse ? [{ name: WHO_ELSE.name, ask: whoElse.ask, why: whoElse.why }] : []),
  ]
  return all.filter((q, i) => all.findIndex((other) => other.ask === q.ask) === i)
}

/** Everything the window beside a meeting shows, as text, so the app on a rep's computer never needs an update to coach like the live page. */
export function besideView(v: View, byHand: HandQuestion[]) {
  const gain = v.gap && v.board.find((b) => b.lever === v.gap!.lever)?.gain
  return {
    now: askingNow(v),
    waiting: NOTHING_YET,
    /** Who said what `now.said` quotes. */
    owner: v.prospect?.split(/\s+/)[0] ?? 'The prospect',
    gap: v.gap && { name: LEVER_NAMES[v.gap.lever], evidence: v.gap.evidence, gain: gain && gain > 0 ? `${money(gain)}/yr` : null },
    numbers: v.board.map((b) => ({ name: LEVER_NAMES[b.lever], value: b.value === null ? '?' : fmt(b.lever, b.value), from: b.said ? 'Said' : b.value === null ? 'Ask' : 'Est', weakest: b.weakest })),
    byHand,
  }
}
export type BesideView = ReturnType<typeof besideView>
