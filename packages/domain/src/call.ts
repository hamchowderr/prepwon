/**
 * One live sales call, as plain data. A model picks what the prospect said out of
 * the transcript (an `Extraction`); everything here is code: which numbers are
 * kept, what the rep sees, and what the prospect's screen may show.
 * Browser-safe: no Node imports.
 */
import { BASE_INPUTS, LEVERS, type Lever, NUMBER_KEYS, type NumberKey, hasFive, publishedValues, stayFromMonthlyLoss, type UsualValues, type Values } from './levers.ts'
import { leverBoard, numbersSaid, type Offer, rankOffers } from './offers.ts'

/** The call's steps, in order. The fix comes only after the gap is found. */
export const CALL_STEPS = ['Goal', 'Why It Matters', 'Find The Gap', 'Pick The Fix', 'Next Step'] as const

/** A number the prospect said, with their words and when (seconds into the recording). */
export type Said = { value: number; quote: string; at: number }

/** One finalized line of the call. `rep` is true for the rep's own lines. */
export type Line = { speaker: string; text: string; at: number; rep: boolean }

/** Seconds each participant spoke, from the meeting's speech events. */
export type Talk = Record<string, { name: string; seconds: number; since: number | null }>

export type SpeechEvent = { participantId: number; name: string; on: boolean; at: number }

export type CallState = {
  /** The rep's name in the meeting, to tell their lines apart; null when not known (the host is the rep). */
  repName: string | null
  prospect: string | null
  transcript: Line[]
  said: Partial<Record<NumberKey, Said>>
  goal: { amount: number | null; why: string | null } | null
  /** The weakest lever, once the prospect describes a concrete problem with it. */
  gap: { lever: Lever; evidence: string } | null
  step: number
  askNext: { question: string; reason: string; alternates: string[] } | null
  /** The prospect's line asking what a fix is worth, if they asked. */
  moneyQuestion: { text: string; at: number } | null
  talk: Talk
  /** Recording-relative time of the newest speech event; closes open turns. */
  talkAt: number
  /** Whether the rep shows the numbers on the prospect's screen. */
  showMath: boolean
  /** Lines the model has read; later lines wait for the next pass. */
  extractedTo: number
  error: string | null
}

/** What the model may report: the numbers, or the share of customers leaving each month, which code turns into the yearly share who stay. */
export const HEARD_KEYS = [...NUMBER_KEYS, 'leaveMonthly'] as const
export type HeardKey = (typeof HEARD_KEYS)[number]

/** What one pass of the model found in the newest lines. */
export type Extraction = {
  numbers: { lever: HeardKey; value: number; quote: string }[]
  goal: { amount: number | null; why: string | null } | null
  gap: { lever: Lever; evidence: string } | null
  moneyQuestion: string | null
  step: number
  askNext: { question: string; reason: string; alternates: string[] }
}

export function newCall(input: { repName?: string | null; prospect?: string | null } = {}): CallState {
  return {
    repName: input.repName?.trim() || null,
    prospect: input.prospect?.trim() || null,
    transcript: [],
    said: {},
    goal: null,
    gap: null,
    step: 0,
    askNext: null,
    moneyQuestion: null,
    talk: {},
    talkAt: 0,
    showMath: false,
    extractedTo: 0,
    error: null,
  }
}

/** Whether a speaker is the rep: matched by first name, or the meeting host when the rep's name is not known. */
export function isRep(speaker: { name: string; isHost: boolean }, repName: string | null): boolean {
  const first = repName?.trim().split(/\s+/)[0]?.toLowerCase()
  if (!first) return speaker.isHost
  return speaker.name.toLowerCase().includes(first)
}

/** A line from a recording, before the two sides are told apart. */
export type SpokenLine = { speaker: string; isHost: boolean; text: string; at: number }

/**
 * Marks which lines are the rep's. A speaker named like the prospect is the
 * owner's side and one named like a teammate is the rep's, by full name before
 * first name. The meeting's host counts as the rep only when nobody is named like a teammate.
 */
export function markSides(lines: SpokenLine[], team: string[], prospect: string | null): Line[] {
  const parts = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const full = (a: string, b: string) => parts(a).join(' ') === parts(b).join(' ')
  const first = (speaker: string, name: string) => parts(speaker).includes(parts(name)[0] ?? '')
  const names = team.filter((n) => n.trim())
  const owner = prospect?.trim() || null
  const side = (speaker: string): boolean | null => {
    if (names.some((n) => full(speaker, n))) return true
    if (owner && (full(speaker, owner) || first(speaker, owner))) return false
    return names.some((n) => first(speaker, n)) ? true : null
  }
  const named = lines.some((l) => side(l.speaker))
  return lines.map(({ speaker, isHost, text, at }) => ({ speaker, text, at, rep: side(speaker) ?? (!named && isHost) }))
}

/** Plausible ranges after normalizing; anything outside is dropped as a mishearing. */
export const SAID_RANGE: Record<HeardKey, [number, number]> = {
  leads: [1, 1_000_000],
  conv: [0.001, 1],
  tx: [0.1, 365],
  sale: [1, 10_000_000],
  margin: [0.001, 0.95],
  existing: [0, 10_000_000],
  stay: [0, 1],
  leaveMonthly: [0, 1],
}

/** The state after one pass that read the lines up to `to`. */
export function applyExtraction(s: CallState, x: Extraction, to: number): CallState {
  const at = s.transcript[to - 1]?.at ?? 0
  const said = { ...s.said }
  for (const n of x.numbers) {
    if (!HEARD_KEYS.includes(n.lever)) continue
    const [lo, hi] = SAID_RANGE[n.lever]
    if (!(n.value >= lo && n.value <= hi)) continue
    if (n.lever === 'leaveMonthly') said.stay = { value: stayFromMonthlyLoss(n.value), quote: n.quote, at }
    else said[n.lever] = { value: n.value, quote: n.quote, at }
  }
  const goal = x.goal && (x.goal.amount || x.goal.why) ? { amount: x.goal.amount ?? s.goal?.amount ?? null, why: x.goal.why ?? s.goal?.why ?? null } : s.goal
  return {
    ...s,
    said,
    goal,
    gap: x.gap && LEVERS.includes(x.gap.lever) ? x.gap : s.gap,
    // The conversation moves forward; a stray earlier step never sends it back.
    step: Math.max(s.step, Math.min(CALL_STEPS.length - 1, Math.max(0, Math.round(x.step)))),
    askNext: x.askNext,
    moneyQuestion: x.moneyQuestion ? { text: x.moneyQuestion, at } : s.moneyQuestion,
    extractedTo: Math.max(s.extractedTo, to),
    error: null,
  }
}

export function saidValues(s: CallState): Partial<Values> {
  const out: Partial<Values> = {}
  for (const l of NUMBER_KEYS) if (s.said[l]) out[l] = s.said[l]!.value
  return out
}

/** The talk record after one speech event; a repeated on or off changes nothing. */
export function applySpeech(talk: Talk, e: SpeechEvent): Talk {
  const key = String(e.participantId)
  const cur = talk[key] ?? { name: e.name, seconds: 0, since: null }
  if (e.on) return cur.since !== null ? talk : { ...talk, [key]: { ...cur, name: e.name, since: e.at } }
  if (cur.since === null) return talk
  return { ...talk, [key]: { ...cur, seconds: cur.seconds + Math.max(0, e.at - cur.since), since: null } }
}

/** The rep's share of the talking (0-100) and each speaker's seconds, open turns counted up to `now`. Null until anyone spoke. */
export function talkShare(talk: Talk, repName: string | null, now: number) {
  const speakers = Object.values(talk).map((t) => ({
    name: t.name,
    seconds: Math.round(t.seconds + (t.since !== null ? Math.max(0, now - t.since) : 0)),
    // Speech events carry no host flag, so without a rep name no one is counted as the rep.
    rep: repName ? isRep({ name: t.name, isHost: false }, repName) : false,
  }))
  const total = speakers.reduce((n, s) => n + s.seconds, 0)
  if (total === 0) return null
  const rep = speakers.filter((s) => s.rep).reduce((n, s) => n + s.seconds, 0)
  return { repPercent: Math.round((rep / total) * 100), speakers: speakers.sort((a, b) => b.seconds - a.seconds) }
}

/**
 * What the rep sees: the transcript's last lines, what was said, the next
 * question, talk time, and the org's offers ranked on the numbers. Until all five
 * numbers are said, money figures rest on `estimates` (the playbook's usual
 * numbers). While a number is neither said nor published there are none.
 */
export function repView(s: CallState, offers: Offer[], estimates: UsualValues | null) {
  const said = saidValues(s)
  const used: Partial<Values> = { ...(estimates && publishedValues(estimates)), ...said }
  const input = hasFive(used) && { offers, said, estimates: used, leak: s.gap?.lever ?? null }
  const { extractedTo: _read, ...rest } = s
  return {
    ...rest,
    steps: CALL_STEPS,
    transcript: s.transcript.slice(-30),
    talkTime: talkShare(s.talk, s.repName, s.talkAt),
    offers: input
      ? rankOffers(input).map(({ offer, ...r }) => ({ ...r, offer: { id: offer.id, name: offer.name, lever: offer.lever, price: offer.price } }))
      : [],
    board: input ? leverBoard(input) : LEVERS.map((lever) => ({ lever, value: used[lever] ?? null, said: said[lever] !== undefined, weakest: s.gap?.lever === lever, gain: null })),
    /** Their existing customers: shown once one is said, or when the industry has a usual stay rate. */
    base: BASE_INPUTS.some((k) => used[k] !== undefined) ? BASE_INPUTS.map((key) => ({ key, value: used[key] ?? null, said: said[key] !== undefined })) : [],
    estimated: !numbersSaid(said, used),
  }
}

/**
 * The prospect's screen: only what they said themselves, and only while the rep
 * shows the math. Never estimates, offers, prices, coaching or the transcript.
 */
export function prospectView(s: CallState) {
  return {
    prospect: s.prospect,
    showMath: s.showMath,
    said: s.showMath ? s.said : {},
    goal: s.showMath ? s.goal : null,
    gap: s.showMath ? s.gap : null,
  }
}
