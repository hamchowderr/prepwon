/**
 * One live sales call, as plain data. A model picks what the prospect said out of
 * the transcript (an `Extraction`); everything here is code: which numbers are
 * kept, what the rep sees, and what the prospect's screen may show.
 * Browser-safe: no Node imports.
 */
import type { Better } from './better.ts'
import { CAPACITY_KEYS, type CapacityKey, type CapacityUnit, capacitySums, DEFAULT_UNIT, wasSaid } from './capacity.ts'
import { closeOfAll, FUNNEL_KEYS, funnelGap, type FunnelKey, funnelToAsk, restate, type SaidChecks, type SaidFunnel, type SaidPeriod, saidStages, SYSTEM_CHECK_KEYS, SYSTEM_CHECKS, type SystemCheck, yearly } from './call-funnel.ts'
import { FUNNEL_STAGES, pastCustomers } from './funnel.ts'
import { BASE_INPUTS, LEVERS, type Lever, NUMBER_KEYS, type NumberKey, hasFive, publishedValues, stayFromMonthlyLoss, type UsualValues, type Values } from './levers.ts'
import { leverBoard, numbersSaid, type Offer, rankOffers } from './offers.ts'
import type { ConfirmedLine } from './confirm-call.ts'
import { payoff } from './payoff.ts'
import { heardWords, type OwnerWords, REAL_EXAMPLE } from './example.ts'
import { type LikelyPushback, settleEarly } from './likely-pushback.ts'
import { halfTime, heardNextStep, NEARLY_OVER_MINUTES, type NextStep, SET_A_DAY } from './next-step.ts'
import { type OpeningLine, openingNow } from './opening.ts'
import { heardPriceCheck, type HeardPriceCheck, type PriceCheck, priceCheck } from './price-check.ts'
import type { TeamAnswers } from './answers.ts'
import { addPushbacks, type HeardPushback, openPushback, type Pushback, type PushbackKind } from './pushback.ts'
import { AFTER_YES, heardSteps, type YesStep } from './after-yes.ts'
import { type RecapLine, recapNow } from './recap.ts'
import { askTried, TRIED_BEFORE } from './tried-before.ts'
import { type Decider, type HeardDecider, heardDecider, WHO_ELSE } from './who-else.ts'
import { addWork, referencePrice, type SaidWork, WORK_KEYS, type WorkKey, workCost } from './work-cost.ts'

/** The call's steps, in order. The fix comes only after the gap is found. */
export const CALL_STEPS = ['Goal', 'Why It Matters', 'Find The Gap', 'Pick The Fix', 'Next Step'] as const

/** A number the prospect said, with their words and when (seconds into the recording). */
export type Said = { value: number; quote: string; at: number }

/** One finalized line of the call. `rep` is true for the rep's own lines. */
export type Line = { speaker: string; text: string; at: number; rep: boolean }

/** Seconds each participant spoke, from the meeting's speech events. */
export type Talk = Record<string, { name: string; seconds: number; since: number | null }>

export type SpeechEvent = { participantId: number; name: string; on: boolean; at: number }

export type CallState = PriceCheck & {
  /** The rep's name in the meeting, to tell their lines apart; null when not known (the host is the rep). */
  repName: string | null
  prospect: string | null
  transcript: Line[]
  /** What the rep says first, as it stood when the call began. Calls saved before these were kept have none. */
  opening?: OpeningLine[]
  /** What to go over from the last call, on a second call. Calls saved before it was kept have none. */
  recap?: RecapLine[]
  /** What the rep confirmed by phone before the call, in the rep's words. Calls saved before these were kept have none. */
  confirmed?: ConfirmedLine[]
  said: Partial<Record<NumberKey, Said>>
  /** Their room for more work, in `unit`. Calls saved before it was heard have neither. */
  capacity?: Partial<Record<CapacityKey, Said>>
  /** What the prospect's industry counts its room in; null when the industry is not known. */
  unit?: CapacityUnit | null
  /** Their enquiries and what becomes of them, as they said it. Calls saved before it was heard have neither this nor `checks`. */
  funnel?: SaidFunnel
  /** What an enquiry gets today, yes or no. */
  checks?: SaidChecks
  /** The parts of what work done by hand costs them. */
  work?: SaidWork
  goal: { amount: number | null; why: string | null } | null
  /** The weakest lever, once the prospect describes a concrete problem with it. */
  gap: { lever: Lever; evidence: string } | null
  step: number
  askNext: { question: string; reason: string; alternates: string[] } | null
  /** The prospect's line asking what a fix is worth, if they asked. */
  moneyQuestion: { text: string; at: number } | null
  /** Each time they held back instead of saying yes, oldest first. Calls saved before these were heard have none. */
  pushbacks?: Pushback[]
  /** The report's likely pushbacks, and the ones the owner has already answered about. Calls saved before these were kept have neither. */
  likely?: LikelyPushback[]
  settled?: PushbackKind[]
  /** Who else has a say, once the prospect said. Calls saved before it was heard have none. */
  decider?: Decider | null
  /** What has to happen on their side between a yes and starting. Empty until they answer; calls saved before it was heard have none. */
  afterYes?: YesStep[]
  /** A problem they told in general terms, and one real time it happened. Calls saved before these were heard have neither. */
  problem?: OwnerWords | null
  example?: OwnerWords | null
  /** What made them book this call. Calls saved before it was heard have none. */
  booked?: OwnerWords | null
  /** What they already tried for it, what worked and what didn't. Calls saved before it was heard have none. */
  tried?: OwnerWords | null
  /** The day or definite next step both agreed on. Calls saved before it was heard have none. */
  nextStep?: NextStep | null
  talk: Talk
  /** Recording-relative time of the newest speech event; closes open turns. */
  talkAt: number
  /** Whether the rep shows the numbers on the prospect's screen. */
  showMath: boolean
  /** The report's before and after, and whether the rep shows it. Calls saved before these were kept have neither. */
  better?: Better | null
  showBetter?: boolean
  /** Lines the model has read; later lines wait for the next pass. */
  extractedTo: number
  error: string | null
}

/** What the model may report: the numbers, their room for more work, their funnel, work done by hand, or the share of customers leaving each month, which code turns into the yearly share who stay. */
export const HEARD_KEYS = [...NUMBER_KEYS, ...CAPACITY_KEYS, ...FUNNEL_KEYS, ...WORK_KEYS, 'leaveMonthly'] as const
export type HeardKey = (typeof HEARD_KEYS)[number]

/** What one pass of the model found in the newest lines. */
export type Extraction = HeardPriceCheck & {
  /** `per` is the period a lead count or the tools' cost was said for; code turns it into the others. */
  numbers: { lever: HeardKey; value: number; per?: SaidPeriod | null; quote: string }[]
  checks: { check: SystemCheck; yes: boolean; quote: string }[]
  goal: { amount: number | null; why: string | null } | null
  gap: { lever: Lever; evidence: string } | null
  moneyQuestion: string | null
  pushbacks: HeardPushback[]
  /** The owner's words when they answered a question back without saying what holds them back. */
  vague?: string | null
  /** Likely pushbacks the owner just answered about before raising them, with their words. */
  settled?: HeardPushback[]
  decider?: HeardDecider | null
  /** The steps the owner just named between a yes and starting, or one with no step when they said nothing is needed. */
  afterYes?: YesStep[]
  /** The owner's words for a problem told in general terms. */
  problem?: string | null
  /** The owner's words for one real time it happened. */
  example?: string | null
  /** The owner's words for what made them book. */
  booked?: string | null
  /** The owner's words for what they already tried. */
  tried?: string | null
  /** The words that agreed a next step. */
  nextStep?: string | null
  step: number
  askNext: { question: string; reason: string; alternates: string[] }
}

export function newCall(input: { repName?: string | null; prospect?: string | null; unit?: CapacityUnit | null; likely?: LikelyPushback[]; better?: Better | null; opening?: OpeningLine[]; confirmed?: ConfirmedLine[]; recap?: RecapLine[] } = {}): CallState {
  return {
    repName: input.repName?.trim() || null,
    prospect: input.prospect?.trim() || null,
    transcript: [],
    opening: input.opening ?? [],
    confirmed: input.confirmed ?? [],
    recap: input.recap ?? [],
    said: {},
    capacity: {},
    unit: input.unit ?? null,
    funnel: {},
    checks: {},
    work: {},
    goal: null,
    gap: null,
    step: 0,
    askNext: null,
    moneyQuestion: null,
    pushbacks: [],
    likely: input.likely ?? [],
    settled: [],
    decider: null,
    afterYes: [],
    problem: null,
    example: null,
    booked: null,
    tried: null,
    nextStep: null,
    fix: null,
    price: null,
    rating: null,
    missing: null,
    talk: {},
    talkAt: 0,
    showMath: false,
    better: input.better ?? null,
    showBetter: false,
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
 * A recording the rep started by themselves, of the computer's own sound: a talk
 * in one room, or a call in an app Recall can't notice.
 */
export const SOUND_SOURCES = ['room', 'app'] as const
export type SoundSource = (typeof SOUND_SOURCES)[number]

/** Everyone in a room shares one microphone, so nobody can say who said what. */
export const IN_THE_ROOM = 'In The Room'

/**
 * Names who spoke in the computer's own sound, where Recall knows only the
 * microphone (its "Host") and what the computer plays (its "Guest").
 * In an app the microphone is the rep and the rest is the other side.
 * https://docs.recall.ai/docs/in-person-recording-transcription
 */
export function whoSpoke<T extends { speaker: string; isHost: boolean }>(line: T, source: SoundSource, rep: string | null, prospect: string | null): T {
  if (source === 'room') return { ...line, speaker: IN_THE_ROOM, isHost: false }
  const isHost = line.isHost || line.speaker === 'Host'
  return { ...line, isHost, speaker: isHost ? rep || 'Rep' : prospect || 'Prospect' }
}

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

/** Whether everyone who joined a call is on the rep's side, so the other side never came. False when nobody joined at all. */
export function onlyOurSide(people: { name: string; isHost: boolean }[], team: string[], prospect: string | null): boolean {
  return people.length > 0 && markSides(people.map((p) => ({ speaker: p.name, isHost: p.isHost, text: '', at: 0 })), team, prospect).every((l) => l.rep)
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
  room: [1, 1_000_000],
  empty: [0, 1_000_000],
  worth: [1, 10_000_000],
  leaveMonthly: [0, 1],
  workdays: [1, 7],
  reached: [0, 1],
  booked: [0, 1],
  showed: [0, 1],
  closed: [0.001, 1],
  contacts: [1, 10_000_000],
  urgency: [0, 10],
  people: [1, 10_000],
  hours: [0.1, 168],
  teamHours: [0.1, 100_000],
  hourly: [1, 10_000],
  rework: [0, 100_000],
  tools: [0, 10_000_000],
}

const isCapacity = (k: HeardKey): k is CapacityKey => (CAPACITY_KEYS as readonly string[]).includes(k)
const isFunnel = (k: HeardKey): k is FunnelKey => (FUNNEL_KEYS as readonly string[]).includes(k)
const isWork = (k: HeardKey): k is WorkKey => (WORK_KEYS as readonly string[]).includes(k)

/** The state after one pass that read the lines up to `to`. */
export function applyExtraction(s: CallState, x: Extraction, to: number): CallState {
  const at = s.transcript[to - 1]?.at ?? 0
  const said = { ...s.said }
  const capacity = { ...s.capacity }
  const funnel = { ...s.funnel }
  const checks = { ...s.checks }
  let work = { ...s.work }
  const theirs = s.transcript.slice(0, to).filter((l) => !l.rep).map((l) => l.text)
  // The days they are open come first, because a daily count needs them.
  for (const n of [...x.numbers].sort((a, b) => Number(b.lever === 'workdays') - Number(a.lever === 'workdays'))) {
    if (!HEARD_KEYS.includes(n.lever)) continue
    const [lo, hi] = SAID_RANGE[n.lever]
    const value = n.lever === 'leads' && n.per ? yearly(n.value, n.per, funnel) : n.value
    if (!(value >= lo && value <= hi)) continue
    if (n.lever === 'leaveMonthly') said.stay = { value: stayFromMonthlyLoss(n.value), quote: n.quote, at }
    // These go on a page the prospect reads, so their quote must be in the transcript.
    else if (isCapacity(n.lever)) {
      if (wasSaid(n.quote, theirs)) capacity[n.lever] = { value, quote: n.quote, at }
    } else if (isFunnel(n.lever)) {
      if (wasSaid(n.quote, theirs)) funnel[n.lever] = { value, quote: n.quote, at }
    } else if (isWork(n.lever)) {
      if (wasSaid(n.quote, theirs)) work = addWork(work, n.lever, { value, quote: n.quote, at }, n.per)
    } else {
      said[n.lever] = { value, quote: n.quote, at }
      if (n.lever !== 'leads') continue
      if (n.per && wasSaid(n.quote, theirs)) funnel.enquiries = { value: n.value, per: n.per, quote: n.quote, at }
      else delete funnel.enquiries
    }
  }
  // A daily count heard before their working days is worked out again on them.
  if (said.leads && funnel.enquiries) said.leads = { ...said.leads, value: yearly(funnel.enquiries.value, funnel.enquiries.per, funnel) }
  for (const c of x.checks) if (SYSTEM_CHECK_KEYS.includes(c.check) && wasSaid(c.quote, theirs)) checks[c.check] = { yes: c.yes, quote: c.quote, at }
  const goal = x.goal && (x.goal.amount || x.goal.why) ? { amount: x.goal.amount ?? s.goal?.amount ?? null, why: x.goal.why ?? s.goal?.why ?? null } : s.goal
  return {
    ...s,
    said,
    capacity,
    funnel,
    checks,
    work,
    goal,
    gap: x.gap && LEVERS.includes(x.gap.lever) ? x.gap : s.gap,
    // The conversation moves forward; a stray earlier step never sends it back.
    step: Math.max(s.step, Math.min(CALL_STEPS.length - 1, Math.max(0, Math.round(x.step)))),
    askNext: x.askNext,
    moneyQuestion: x.moneyQuestion ? { text: x.moneyQuestion, at } : s.moneyQuestion,
    pushbacks: addPushbacks(s.pushbacks ?? [], x.pushbacks, s.transcript.slice(0, to), x.vague),
    settled: [...new Set([...(s.settled ?? []), ...(x.settled ?? []).filter((p) => wasSaid(p.quote, theirs)).map((p) => p.kind)])],
    decider: heardDecider(s.decider ?? null, x.decider, s.transcript.slice(0, to), at),
    afterYes: heardSteps(s.afterYes ?? [], x.afterYes, s.transcript.slice(0, to)),
    problem: heardWords(s.problem ?? null, x.problem, s.transcript.slice(0, to), at),
    example: heardWords(s.example ?? null, x.example, s.transcript.slice(0, to), at),
    booked: heardWords(s.booked ?? null, x.booked, s.transcript.slice(0, to), at),
    tried: heardWords(s.tried ?? null, x.tried, s.transcript.slice(0, to), at),
    nextStep: heardNextStep(s.nextStep ?? null, x.nextStep, s.transcript.slice(0, to), at),
    ...heardPriceCheck(s, x, s.transcript.slice(0, to), at),
    extractedTo: Math.max(s.extractedTo, to),
    error: null,
  }
}

export function saidValues(s: CallState): Partial<Values> {
  const out: Partial<Values> = {}
  for (const l of NUMBER_KEYS) if (s.said[l]) out[l] = s.said[l]!.value
  // Their stages multiply out to the same share, so it is not asked again.
  out.conv ??= closeOfAll(s.funnel ?? {})
  if (out.conv === undefined) delete out.conv
  return out
}

/** The capacity numbers the prospect said. */
export function saidCapacity(s: CallState): Partial<Record<CapacityKey, number>> {
  return Object.fromEntries(CAPACITY_KEYS.flatMap((k) => (s.capacity?.[k] ? [[k, s.capacity[k].value]] : [])))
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

/** The fixed question to ask now in place of the model's, or null. `left`: minutes of the booked time, null when not known. */
export function askNow(s: CallState, left: number | null = null, booked: number | null = null): { name: string; ask: string; why: string } | null {
  if (!s.nextStep && left !== null && left <= NEARLY_OVER_MINUTES) return SET_A_DAY
  const late = halfTime({ gap: s.gap !== null, picked: !!s.fix || s.step >= CALL_STEPS.indexOf('Next Step'), left, booked })
  if (late && s.transcript.length) return late
  // An example belongs to finding the gap; once the fix is being picked the call has moved on.
  if (s.step < CALL_STEPS.indexOf('Pick The Fix') && s.problem && !s.example) return REAL_EXAMPLE
  const check = priceCheck(s)
  if (check) return check
  if (s.step < CALL_STEPS.indexOf('Pick The Fix') && !s.fix && askTried(s)) return TRIED_BEFORE
  const known = s.decider || s.pushbacks?.some((p) => p.kind === 'decider') || s.confirmed?.some((c) => c.key === 'decider')
  if (s.step >= CALL_STEPS.indexOf('Pick The Fix') && !known) return WHO_ELSE
  // The steps come once a price is on the table and before the next step is agreed.
  if ((s.step >= CALL_STEPS.indexOf('Next Step') || (s.step >= CALL_STEPS.indexOf('Pick The Fix') && s.moneyQuestion)) && !s.nextStep && !s.afterYes?.length) return AFTER_YES
  // A likely pushback is settled between finding the gap and naming a price: after that, it is answered when it comes.
  return s.gap && !s.moneyQuestion && s.step < CALL_STEPS.indexOf('Next Step') ? settleEarly(s) : null
}

/** The parts of the manual work they said, in the order they add up, and the total once there is one. Null until one is said. */
function workView(w: SaidWork) {
  const parts = WORK_KEYS.flatMap((key) => (w[key] ? [{ key, value: w[key].value, per: w[key].per ?? null, quote: w[key].quote }] : []))
  return parts.length ? { parts, total: workCost(w) } : null
}

const FUNNEL_ROWS = ['enquiries', 'workdays', ...FUNNEL_STAGES, 'contacts'] as const

/** The rep's side of the funnel. Null until they said something about it. */
function funnelView(f: SaidFunnel, sale: number | null) {
  if (!Object.keys(f).length) return null
  const [next] = funnelToAsk(f, sale !== null)
  // The days count only for a daily figure, and old contacts only once they come up.
  const rows = FUNNEL_ROWS.filter((k) => f[k] || (k === 'workdays' ? next === 'workdays' : k !== 'contacts'))
  return {
    rows: rows.map((key) => ({ key, value: f[key]?.value ?? null, per: key === 'enquiries' ? (f.enquiries?.per ?? null) : null })),
    restate: restate(f),
    gap: funnelGap(f, sale),
  }
}

function pastCustomersOf(used: Partial<Values>, said: Partial<Values>, years: number | null) {
  const range = years === null ? null : pastCustomers({ years, customersPerYear: (used.leads ?? 0) * (used.conv ?? 0) })
  return range && { ...range, years: years!, said: said.leads !== undefined && said.conv !== undefined }
}

/**
 * What the rep sees: the transcript's last lines, what was said, the next
 * question, talk time, and the org's offers ranked on the numbers. Until all five
 * numbers are said, money figures rest on `estimates` (the playbook's usual
 * numbers). While a number is neither said nor published there are none.
 * `years` is how long the business has run, from its report. `left` and
 * `booked` are the minutes left and the minutes booked, null when not known.
 */
export function repView(s: CallState, offers: Offer[], estimates: UsualValues | null, years: number | null = null, left: number | null = null, answers: TeamAnswers = {}, booked: number | null = null) {
  const said = saidValues(s)
  const used: Partial<Values> = { ...(estimates && publishedValues(estimates)), ...said }
  const input = hasFive(used) && { offers, said, estimates: used, leak: s.gap?.lever ?? null, signals: saidStages(s.funnel ?? {}) }
  const work = workView(s.work ?? {})
  const workYear = work?.total?.cost.year ?? null
  // Before the five numbers are known, the fixes for manual work can still be weighed on its own cost.
  const ranked = input ? rankOffers({ ...input, work: workYear }) : workYear === null ? [] : rankOffers({ offers: offers.filter((o) => o.lever === 'margin'), said, estimates: {} as Values, leak: s.gap?.lever ?? null, work: workYear })
  const room = saidCapacity(s)
  const unit = s.unit ?? DEFAULT_UNIT
  const { extractedTo: _read, unit: _unit, pushbacks, likely: _likely, settled: _settled, ...rest } = s
  return {
    ...rest,
    steps: CALL_STEPS,
    transcript: s.transcript.slice(-30),
    talkTime: talkShare(s.talk, s.repName, s.talkAt),
    /** What they just pushed back with, and what to say back: the org's own answer, or the fixed question. */
    pushback: openPushback(pushbacks ?? [], s.transcript.at(-1)?.at ?? 0, answers),
    askNow: askNow(s, left, booked),
    /** What to say first, until the call moves on. */
    opening: openingNow(s),
    /** What to go over from the last call, in place of the opening. */
    recap: recapNow(s),
    /** Each fix with what it is worth and, once they said enough, the customers that cover its price beside the enquiries they lose. */
    offers: ranked.map(({ offer, ...r }) => ({ ...r, payoff: r.fromWork ? null : payoff(offer, said, s.funnel ?? {}), offer: { id: offer.id, name: offer.name, lever: offer.lever, price: offer.price, monthly: offer.monthly ?? null } })),
    board: input ? leverBoard(input) : LEVERS.map((lever) => ({ lever, value: used[lever] ?? null, said: said[lever] !== undefined, weakest: s.gap?.lever === lever, gain: null })),
    /** Their existing customers: shown once one is said, or when the industry has a usual stay rate. */
    base: BASE_INPUTS.some((k) => used[k] !== undefined) ? BASE_INPUTS.map((key) => ({ key, value: used[key] ?? null, said: said[key] !== undefined })) : [],
    /** How many customers they may have had, from their years in business. `said` when both numbers it rests on are theirs. */
    pastCustomers: pastCustomersOf(used, said, years),
    /** Their room for more work: shown once the industry is known or one is said. Never estimated. */
    capacity: s.unit || Object.keys(room).length ? { unit, rows: CAPACITY_KEYS.map((key) => ({ key, value: room[key] ?? null })), sums: capacitySums(room, unit) } : null,
    /** Their enquiries stage by stage, their numbers to say back, and what the gap is worth. Never estimated. */
    funnel: funnelView(s.funnel ?? {}, said.sale ?? null),
    /** What an enquiry gets today. Shown once the call is at the gap, or one is answered. */
    checks: s.step >= 2 || Object.keys(s.checks ?? {}).length ? SYSTEM_CHECK_KEYS.map((key) => ({ key, ...SYSTEM_CHECKS[key], yes: s.checks?.[key]?.yes ?? null })) : [],
    /** How urgent fixing it is to them, out of 10. */
    urgency: s.funnel?.urgency?.value ?? null,
    /** What work done by hand costs them, part by part, with a price to hold it against. Never estimated. */
    work: work && { ...work, price: work.total && referencePrice(work.total) },
    estimated: !numbersSaid(said, used),
  }
}

/**
 * The prospect's screen: only what they said themselves, and only while the rep
 * shows the math, and the before and after while the rep shows that. Never
 * estimates, offers, prices, coaching or the transcript.
 */
export function prospectView(s: CallState) {
  const f = s.funnel ?? {}
  // Their count as they gave it takes the place of the yearly one, which may rest on a usual working week.
  const { leads: _yearly, ...rest }: CallState['said'] = s.said
  // The parts show only with the total they add up to.
  const work = workView(s.work ?? {})
  const said: CallState['said'] = f.enquiries ? rest : s.said
  return {
    prospect: s.prospect,
    showMath: s.showMath,
    said: s.showMath ? said : {},
    funnel: s.showMath ? FUNNEL_ROWS.flatMap((key) => (f[key] ? [{ key, value: f[key].value, per: key === 'enquiries' ? f.enquiries!.per : null, quote: f[key].quote }] : [])) : [],
    work: s.showMath && work?.total ? work : null,
    goal: s.showMath ? s.goal : null,
    gap: s.showMath ? s.gap : null,
    better: (s.showBetter && s.better) || null,
  }
}
