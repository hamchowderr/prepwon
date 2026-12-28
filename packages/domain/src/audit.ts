/**
 * The lead leak audit an owner gets after a call: where enquiries are lost from
 * first contact to booked job, what each finding rests on, what it can cost and
 * what to fix first. Code only: no model writes any of it, and every sum on the
 * page is the one that was worked out. Only the fields named here are read from
 * a report or a call, so a question or note for the rep cannot reach the page.
 * Browser-safe: no Node imports.
 */
import type { CallState } from './call.ts'
import { wasSaid } from './capacity.ts'
import { type Comparison, type Standing, standing } from './comparisons.ts'
import { ACTIVE_DAYS, type ContactCounts, QUIET_DAYS } from './contact-list.ts'
import type { PricedService } from './followup.ts'
import { money, percent } from './format.ts'
import { RECOVERY } from './funnel.ts'
import type { Lever } from './levers.ts'
import { matchPlaybook, PLAYBOOK_TEMPLATES } from './library.ts'
import type { Problem, Report, ReportFact } from './report.ts'

export const AUDIT_STAGES = ['find', 'reach', 'answer', 'book'] as const
export type AuditStage = (typeof AUDIT_STAGES)[number]
export const AUDIT_STAGE_NAMES: Record<AuditStage, string> = {
  find: 'Finding You',
  reach: 'Getting In Touch',
  answer: 'Getting An Answer',
  book: 'Booking The Job',
}

/** `confirmed`: seen on a page, counted by the owner or said on the call. `assumed`: worked out from something else. `ask`: only the owner knows. */
export type AuditLabel = 'confirmed' | 'assumed' | 'ask'
export const AUDIT_LABELS: Record<AuditLabel, string> = { confirmed: 'Confirmed', assumed: 'Assumed', ask: 'Ask The Owner' }

export const AUDIT_PERIODS = ['week', 'two-weeks', 'month'] as const
export type AuditPeriod = (typeof AUDIT_PERIODS)[number]
export const AUDIT_PERIOD_NAMES: Record<AuditPeriod, string> = { week: 'One Week', 'two-weeks': 'Two Weeks', month: 'One Month' }
const PERIODS: Record<AuditPeriod, { text: string; times: number; sum: string | null }> = {
  week: { text: 'one week', times: 52, sum: '52 ÷ 12' },
  'two-weeks': { text: 'two weeks', times: 26, sum: '26 ÷ 12' },
  month: { text: 'one month', times: 12, sum: null },
}

/** What the rep adds: the owner's own counts and numbers, and what to fix first. */
export type AuditInputs = {
  /** Null until the owner gives counts or agrees to a test. */
  phone: {
    from: 'log' | 'test'
    /** A test counts only when the owner agreed to it on the call. */
    agreed: boolean
    period: AuditPeriod
    /** Every call in the period, or every test made. */
    total: number | null
    /** Calls nobody answered or got back to. */
    missed: number | null
    /** Enquiries that waited over an hour for a first reply. */
    slow: number | null
  } | null
  /** Quotes that got no answer in a month, by the owner's count. */
  quiet: number | null
  /** The share of enquiries that become customers, and the average sale, when the owner gave them. */
  rate: number | null
  sale: number | null
  /** What was counted in the owner's contact export. The file itself is never kept. */
  contacts: ContactCounts | null
  /** The service to start with, and the finding it fixes. Null picks for the rep. */
  serviceId: string | null
  leakId: string | null
  /** Findings the rep took off the page, by id. */
  removed: string[]
}

export const NO_AUDIT_INPUTS: AuditInputs = { phone: null, quiet: null, rate: null, sale: null, contacts: null, serviceId: null, leakId: null, removed: [] }

/** Why the rep's numbers cannot be used as they are, or null when they can. */
export function auditInputProblem({ phone }: AuditInputs): string | null {
  if (!phone) return null
  const { from, agreed, total, missed, slow } = phone
  if (from === 'test' && !agreed) return 'A test counts only when the owner agreed to it on the call.'
  if (from === 'test' && !total) return 'Say how many tests were made.'
  if (missed === null && slow === null) return 'Add the missed calls or the slow replies.'
  if (total !== null && missed !== null && missed > total) return 'There are more missed calls than calls.'
  if (from === 'test' && slow !== null && slow > total!) return 'There are more slow replies than tests.'
  return null
}

type OwnerNumber = { value: number; quote: string }
type UsualNumber = { value: number; source: string }

/** All the page may use from the report and the call, kept with the audit so a report made again does not change it. */
export type AuditEvidence = {
  facts: ReportFact[]
  /** Public checks with no answer, with what was looked at. */
  unchecked: { field: string; looked: string | null }[]
  problems: Pick<Problem, 'lever' | 'problem' | 'quote' | 'source' | 'basis' | 'usual'>[]
  /** What the owner said is going wrong, in their words. */
  told: { lever: Lever; quote: string } | null
  rate: OwnerNumber | null
  sale: OwnerNumber | null
  usual: { industry: string; rate: UsualNumber | null; sale: UsualNumber | null } | null
  /** The services the report picked, by id. */
  picked: string[]
}

/** One number in a cost. `low` and `high` differ when it is assumed. */
export type AuditFactor = { name: string; low: number; high: number; text: string; note: string; source: string | null }
/** What a leak can cost a month, with its sum written out from the numbers shown. */
export type AuditCost = { low: number; high: number; text: string; sum: string; factors: AuditFactor[] }

export type AuditFinding = {
  id: string
  stage: AuditStage
  label: AuditLabel
  title: string
  /** Null when the title says it all. */
  detail: string | null
  /** The words it rests on. */
  quote: string | null
  source: { name: string; url: string | null }
  /** Whether enquiries can be lost here; false for something that was checked and is only worth knowing. */
  leak: boolean
  cost: AuditCost | null
  /** What a cost still needs. */
  needs: string | null
}

export type AuditFee = { amount: number; days: number }
export type AuditFix = { serviceId: string; name: string; does: string | null; price: number | null; monthly: number | null; leak: { id: string; title: string } | null }

/** The calls in the owner's log, for the picture of them. `rate` and `sale` are what a call won back is worked out from; null when either is not known. */
export type AuditCalls = { total: number; missed: number; period: AuditPeriod; worth: { rate: AuditFactor; sale: AuditFactor } | null }

/** One of their numbers beside a published one. */
export type AuditComparison = {
  id: string
  name: string
  unit: 'share' | 'seconds'
  theirs: number
  usual: number
  better: Comparison['better']
  standing: Standing
  /** Who the other number comes from, and where to read it. */
  who: string
  source: string
}

export type AuditPage = {
  version: 1
  from: string
  to: { name: string; company: string }
  /** Null without a phone log that has every call and the missed ones. */
  calls: AuditCalls | null
  compare: AuditComparison[]
  /** Who is in the owner's contact list. Left out without one. */
  list?: Pick<ContactCounts, 'people' | 'stages' | 'services'>
  findings: AuditFinding[]
  notChecked: { name: string; looked: string }[]
  fix: AuditFix | null
  fee: AuditFee | null
}

export type AuditService = PricedService & { lever?: Lever; templateId?: string | null }

/** What anyone can check from outside, in page order. */
const CHECKS = [
  { field: 'search_rankings', stage: 'find', name: 'Your Services On Google' },
  { field: 'rating', stage: 'find', name: 'Rating And Reviews' },
  { field: 'owner_replies', stage: 'find', name: 'Replies To Reviews' },
  { field: 'site_links', stage: 'reach', name: 'Booking And Contact Links' },
  { field: 'site_speed', stage: 'reach', name: 'Website Speed On A Phone' },
  { field: 'clear_next_step', stage: 'reach', name: 'The First Thing A Visitor Can Do' },
  { field: 'reply_speed', stage: 'answer', name: 'The Reply Time You Promise' },
  { field: 'how_customers_buy', stage: 'book', name: 'How A New Customer Buys' },
  { field: 'lead_tracking', stage: 'book', name: 'How Enquiries Are Tracked' },
] as const satisfies { field: string; stage: AuditStage; name: string }[]

const FIELDS: string[] = CHECKS.map((c) => c.field)
const GOOD_SECONDS_SOURCE = 'https://web.dev/articles/lcp'
/** Google counts the main content showing within this many seconds as good. */
const GOOD_SECONDS = 2.5

const positive = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0

/** Reads what the page may use. A number or a problem from the call counts only when its words are in what the owner said. */
export function auditEvidence(report: Report | null, call: CallState | null): AuditEvidence {
  const facts = (report?.facts ?? []).filter((f) => FIELDS.includes(f.field)).map(({ field, label, value, source, quote }) => ({ field, label, value, source, quote }))
  const spoken = (call?.transcript ?? []).filter((l) => !l.rep).map((l) => l.text)
  const heard = (key: 'conv' | 'sale'): OwnerNumber | null => {
    const s = call?.said[key]
    return s && positive(s.value) && wasSaid(s.quote, spoken) ? { value: s.value, quote: s.quote } : null
  }
  const playbook = matchPlaybook(report?.industry ?? null, PLAYBOOK_TEMPLATES)
  const usual = (key: 'conv' | 'sale'): UsualNumber | null => {
    // The kind of business the report found has its own numbers; the industry's are for when it found none.
    const asked = report?.variant ? report.numbersToAsk?.find((n) => n.lever === key) : null
    const value = report?.variant ? asked?.usual : playbook?.values[key]
    const source = report?.variant ? asked?.usualSource : playbook?.sources[key]
    return positive(value) && source ? { value, source } : null
  }
  const gap = call?.gap
  return {
    facts,
    unchecked: CHECKS.filter((c) => !facts.some((f) => f.field === c.field)).map(({ field }) => ({
      field,
      looked: report ? (report.openQuestions?.find((q) => q.field === field)?.checked ?? null) : 'No report was made before this page, so this was not checked.',
    })),
    problems: (report?.problems ?? [])
      .filter((p) => p.lever === 'leads' || p.lever === 'conv')
      .map(({ lever, problem, quote, source, basis, usual: id }) => ({ lever, problem, quote, source, basis, ...(id && { usual: id }) })),
    told: gap && (gap.lever === 'leads' || gap.lever === 'conv') && wasSaid(gap.evidence, spoken) ? { lever: gap.lever, quote: gap.evidence } : null,
    rate: heard('conv'),
    sale: heard('sale'),
    usual: playbook ? { industry: report?.variant ?? playbook.name, rate: usual('conv'), sale: usual('sale') } : null,
    picked: (report?.fixes ?? []).map((f) => f.id),
  }
}

const count = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })
const range = (low: string, high: string) => (low === high ? low : `${low} to ${high}`)
/** One decimal of a percent, as `percent` shows it, so the sum on the page is the one that was worked out. */
const shown = (share: number) => Math.round(share * 1000) / 1000

const rateFactor = (low: number, high: number, note: string, source: string | null): AuditFactor => {
  const [l, h] = [shown(low), shown(high)]
  return { name: 'Enquiries That Become Customers', low: l, high: h, text: range(percent(l), percent(h)), note, source }
}
const saleFactor = (low: number, high: number, note: string, source: string | null): AuditFactor => {
  const [l, h] = [Math.round(low), Math.round(high)]
  return { name: 'Average Sale', low: l, high: h, text: range(money(l), money(h)), note, source }
}
const shareFactor = (name: string): AuditFactor => ({
  name,
  low: RECOVERY.worst,
  high: RECOVERY.best,
  text: range(percent(RECOVERY.worst), percent(RECOVERY.best)),
  note: 'Our assumption',
  source: null,
})

/** The owner's number as it is, or a published one as a range from half of it, or null when there is neither. */
function numberFor(key: 'rate' | 'sale', e: AuditEvidence, inputs: AuditInputs): AuditFactor | null {
  const make = key === 'rate' ? rateFactor : saleFactor
  const typed = inputs[key]
  if (positive(typed)) return make(typed, typed, 'Your number', null)
  const said = e[key]
  if (said) return make(said.value, said.value, `You, on our call: “${said.quote}”`, null)
  const usual = e.usual?.[key]
  return usual ? make(usual.value / 2, usual.value, `Assumed: from half of the usual number for ${e.usual!.industry} up to all of it`, usual.source) : null
}

function costOf(factors: AuditFactor[]): AuditCost {
  const times = (side: 'low' | 'high') => Math.round(factors.reduce((n, f) => n * f[side], 1))
  const [low, high] = [times('low'), times('high')]
  const text = range(money(low), money(high))
  return { low, high, text, sum: `${factors.map((f) => f.text).join(' × ')} = ${text} a month`, factors }
}

const NEEDS: Record<'rate' | 'sale', string> = { rate: 'the share of enquiries that become customers', sale: 'your average sale' }

/** A cost from a count and the numbers it needs, or what is missing. A count of none costs nothing. */
function costFrom(first: AuditFactor, share: AuditFactor | null, keys: ('rate' | 'sale')[], e: AuditEvidence, inputs: AuditInputs): Pick<AuditFinding, 'cost' | 'needs'> {
  const numbers = keys.map((key) => [key, numberFor(key, e, inputs)] as const)
  const missing = numbers.filter(([, f]) => !f).map(([key]) => NEEDS[key])
  if (missing.length) return { cost: null, needs: `A cost needs ${missing.join(' and ')}.` }
  return { cost: costOf([first, ...(share ? [share] : []), ...numbers.map(([, f]) => f!)]), needs: null }
}

function monthly(n: number, period: AuditPeriod, name: string): AuditFactor {
  const { times, sum, text } = PERIODS[period]
  const exact = (n * times) / 12
  const value = exact >= 10 ? Math.round(exact) : Math.round(exact * 10) / 10
  return { name, low: value, high: value, text: count(value), note: sum ? `${count(n)} in ${text} × ${sum}` : `${count(n)} in ${text}`, source: null }
}

const MISSED_A_MONTH = 'Missed Calls A Month'

/** What answering `n` more of the missed calls is worth a month, worked out the way the finding's own cost is. */
export function wonBack({ period, worth }: AuditCalls, n: number): AuditCost | null {
  return worth && n > 0 ? costOf([monthly(n, period, MISSED_A_MONTH), worth.rate, worth.sale]) : null
}

/** "one week" and the like, for a sentence. */
export const periodText = (period: AuditPeriod) => PERIODS[period].text

/**
 * The weeks in which work worth this much a month adds up to a one-time price,
 * after any monthly price: `first` from the high end and `last` from the low.
 * `last` is null when the low end never gets there. Null when neither does, or
 * when there is no one-time price to add up to.
 */
export function weeksToCover(cost: Pick<AuditCost, 'low' | 'high'>, { price, monthly: fee }: Pick<AuditFix, 'price' | 'monthly'>): { first: number; last: number | null } | null {
  if (!price) return null
  const week = (amount: number) => {
    const left = ((amount - (fee ?? 0)) * 12) / 52
    return left > 0 ? Math.ceil(price / left) : null
  }
  const first = week(cost.high)
  return first === null ? null : { first, last: week(cost.low) }
}

type Found = Omit<AuditFinding, 'cost' | 'needs'> & Partial<Pick<AuditFinding, 'cost' | 'needs'>>
const finding = (f: Found): AuditFinding => ({ cost: null, needs: null, ...f })

const textOf = (value: ReportFact['value']) => (Array.isArray(value) ? value.join(', ') : typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value))
const linesOf = (value: ReportFact['value']) => (Array.isArray(value) ? value : [String(value)])
const siteName = (url: string | null) => (url && URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : null)

/** A link as the report's link check writes it: `"Book" goes to https://… and is dead (answered 404)`. */
const LINK_LINE = /^"(.*)" goes to (\S+) and (.+) \(([^()]*)\)$/

type Checked = { findings: AuditFinding[]; notChecked: { name: string; looked: string }[] }

function readLinks(f: ReportFact, name: string): Checked {
  const links = linesOf(f.value).flatMap((line) => {
    const m = LINK_LINE.exec(line)
    return m ? [{ text: m[1]!, url: m[2]!, said: m[3]!, why: m[4]! }] : []
  })
  const works = links.filter((l) => l.said === 'works')
  // Only an answer from the website, or an address that does not exist, shows a link is broken. The rest may be our check.
  const broken = links.filter((l) => l.said === 'is dead' && l.why !== 'could not be reached')
  const unopened = links.filter((l) => !works.includes(l) && !broken.includes(l))
  const base = { stage: 'reach', label: 'confirmed', quote: null, source: { name: 'We opened each link', url: broken[0]?.url ?? works[0]?.url ?? null } } as const
  return {
    findings: [
      ...(broken.length
        ? [finding({ ...base, id: 'broken-links', leak: true, title: broken.length === 1 ? 'A Link To Reach You Is Broken' : `${broken.length} Links To Reach You Are Broken`, detail: broken.map((l) => `“${l.text}” ${l.why} when we opened it.`).join(' ') })]
        : []),
      ...(works.length ? [finding({ ...base, id: 'site_links', leak: false, title: name, detail: `${works.length === 1 ? 'One link' : `${works.length} links`} we opened ${works.length === 1 ? 'works' : 'work'}: ${works.map((l) => `“${l.text}”`).join(', ')}.`, source: { ...base.source, url: works[0]!.url } })] : []),
    ],
    notChecked:
      unopened.length || !links.length
        ? [{ name, looked: unopened.length ? `${unopened.map((l) => `“${l.text}”`).join(', ')} did not open for our check. That does not show ${unopened.length === 1 ? 'it is' : 'they are'} broken.` : 'We found no link we could open. Phone and email links were not tried.' }]
        : [],
  }
}

/** How long the main content took to show, or null when the test gave no time. */
const secondsIn = (f: ReportFact) => Number(/main content shows at ([\d.]+) s/.exec(linesOf(f.value)[0] ?? '')?.[1]) || null

function readSpeed(f: ReportFact, name: string): Checked {
  const line = linesOf(f.value)[0] ?? ''
  const seconds = secondsIn(f)
  if (!seconds) return { findings: [], notChecked: [{ name, looked: 'The speed test gave no time for the main content.' }] }
  const slow = seconds > GOOD_SECONDS
  return {
    findings: [
      finding({
        id: 'site_speed',
        stage: 'reach',
        label: 'confirmed',
        title: slow ? 'Your Website Is Slow On A Phone' : name,
        detail: `The main content shows after ${count(seconds)} seconds. Google counts ${GOOD_SECONDS} seconds or less as good.`,
        quote: f.quote,
        source: { name: line.startsWith('Google PageSpeed') ? 'Google PageSpeed Insights' : 'Chrome UX Report', url: f.source },
        leak: slow,
      }),
    ],
    notChecked: [],
  }
}

function readRankings(f: ReportFact, name: string): Checked {
  const lines = linesOf(f.value).slice(1)
  const missing = lines.flatMap((l) => (l.endsWith(': no ranking found') ? [l.slice(0, -': no ranking found'.length)] : []))
  const found = lines.filter((l) => /: position \d+ for /.test(l))
  const source = { name: 'Google ranking data from DataForSEO', url: f.source }
  return {
    findings: [
      // A search outside the ones looked at can still show the service, so this is never confirmed.
      ...(missing.length ? [finding({ id: 'unranked', stage: 'find', label: 'assumed', title: 'Some Services May Be Hard To Find On Google', detail: `We found no ranking for ${missing.join(', ')}. We looked at the searches that bring your website the most visits.`, quote: f.quote, source, leak: true })] : []),
      ...(found.length ? [finding({ id: 'search_rankings', stage: 'find', label: 'confirmed', title: name, detail: found.map((l) => l.replace(/ \(https?:[^)]*\)$/, '')).join('. ') + '.', quote: null, source, leak: false })] : []),
    ],
    notChecked: missing.length || found.length ? [] : [{ name, looked: 'The ranking data named none of your services.' }],
  }
}

function readFact(f: ReportFact, stage: AuditStage, name: string): Checked {
  if (f.field === 'site_links') return readLinks(f, name)
  if (f.field === 'site_speed') return readSpeed(f, name)
  if (f.field === 'search_rankings') return readRankings(f, name)
  const site = siteName(f.source)
  // Without the page and its words there is nothing to show for it.
  const proven = !!f.quote && !!site
  return {
    findings: [finding({ id: f.field, stage, label: proven ? 'confirmed' : 'assumed', title: name, detail: textOf(f.value), quote: f.quote, source: { name: site ?? 'Our research before the call', url: site ? f.source : null }, leak: false })],
    notChecked: [],
  }
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
/** The count that settles an industry's usual problem, by the problem's id. */
const SETTLED_BY: Record<string, string> = { 'missed-calls': 'missed-calls', 'busy-phone': 'missed-calls', 'slow-replies': 'slow-replies', 'quiet-quotes': 'quiet-quotes', 'open-quotes': 'quiet-quotes', 'open-estimates': 'quiet-quotes' }

function stageOf(lever: Lever, words: string, usual?: string): AuditStage {
  const settled = usual && SETTLED_BY[usual]
  if (settled) return settled === 'quiet-quotes' ? 'book' : 'answer'
  if (/\b(quotes?|estimates?|proposals?|appointments?|book(ed|ing)?)\b/i.test(words)) return 'book'
  if (/\b(calls?|called|phones?|voicemails?|repl(y|ies)|answer(ed|s)?|messages?)\b/i.test(words)) return 'answer'
  return lever === 'leads' ? 'find' : 'book'
}

/** The counts only the owner has: given, or asked for. */
function ownerCounts(e: AuditEvidence, inputs: AuditInputs): AuditFinding[] {
  const { phone, quiet } = auditInputProblem(inputs) ? { ...inputs, phone: null } : inputs
  const out: AuditFinding[] = []
  const ask = (id: string, stage: AuditStage, title: string, detail: string, where: string) => finding({ id, stage, label: 'ask', title, detail, quote: null, source: { name: where, url: null }, leak: false })
  const log = phone && { name: `Your phone log, ${PERIODS[phone.period].text}`, url: null }
  const test = { name: 'A test you agreed to on our call', url: null }
  const TEST_NEEDS = 'A test shows what a caller meets, not how often. Your phone log gives the count a cost needs.'

  if (phone && phone.missed !== null) {
    const n = phone.missed
    const of = phone.total ? `${count(n)} of ${count(phone.total)}` : count(n)
    const base = { id: 'missed-calls', stage: 'answer', label: 'confirmed', quote: null, leak: n > 0 } as const
    out.push(
      phone.from === 'test'
        ? finding({ ...base, title: 'Test Calls Nobody Answered', detail: `${of} test ${phone.total === 1 ? 'call' : 'calls'} went unanswered.`, source: test, needs: n ? TEST_NEEDS : null })
        : finding({ ...base, title: 'Calls Nobody Got Back To', detail: `${of} ${(phone.total ?? n) === 1 ? 'call' : 'calls'} in ${PERIODS[phone.period].text} got no answer and no call back.`, source: log!, ...(n > 0 && costFrom(monthly(n, phone.period, MISSED_A_MONTH), null, ['rate', 'sale'], e, inputs)) }),
    )
  } else out.push(ask('missed-calls', 'answer', 'Calls Nobody Got Back To', 'How many calls last week got no answer and no call back?', 'Your phone log shows this'))

  if (phone && phone.slow !== null) {
    const n = phone.slow
    const base = { id: 'slow-replies', stage: 'answer', label: 'confirmed', quote: null, leak: n > 0 } as const
    out.push(
      phone.from === 'test'
        ? finding({ ...base, title: 'Tests That Waited Over An Hour', detail: `${count(n)} of ${count(phone.total!)} tests waited over an hour for a first reply.`, source: test, needs: n ? TEST_NEEDS : null })
        : finding({ ...base, title: 'Enquiries That Waited Over An Hour', detail: `${count(n)} ${n === 1 ? 'enquiry' : 'enquiries'} in ${PERIODS[phone.period].text} waited over an hour for a first reply.`, source: log!, ...(n > 0 && costFrom(monthly(n, phone.period, 'Slow Replies A Month'), shareFactor('Share That Goes Elsewhere'), ['rate', 'sale'], e, inputs)) }),
    )
  } else out.push(ask('slow-replies', 'answer', 'Enquiries That Waited Over An Hour', 'How many enquiries last week waited over an hour for a first reply?', 'Your phone and inbox show this'))

  if (quiet !== null)
    out.push(
      finding({ id: 'quiet-quotes', stage: 'book', label: 'confirmed', title: 'Quotes That Went Quiet', detail: `${count(quiet)} ${quiet === 1 ? 'quote' : 'quotes'} in one month got no answer.`, quote: null, source: { name: 'Your own count', url: null }, leak: quiet > 0, ...(quiet > 0 && costFrom(monthly(quiet, 'month', 'Quiet Quotes A Month'), shareFactor('Share That Could Still Say Yes'), ['sale'], e, inputs)) }),
    )
  else out.push(ask('quiet-quotes', 'book', 'Quotes That Went Quiet', 'How many quotes last month got no answer, and who goes back to them?', 'Your quotes or job software show this'))
  return out
}

/** What the owner's contact list shows, as counts. A check its columns cannot answer is listed as not checked. */
function contactFindings(c: ContactCounts | null): Checked {
  if (!c) return { findings: [], notChecked: [] }
  const out: Checked = { findings: [], notChecked: [] }
  const add = (id: string, n: number | null, title: string, detail: string, column: string, leak = false) => {
    if (n === null) out.notChecked.push({ name: title, looked: `Your contact list has no ${column}.` })
    else out.findings.push(finding({ id, stage: 'book', label: 'confirmed', title, detail, quote: null, source: { name: `Your contact list, ${count(c.people)} ${c.people === 1 ? 'person' : 'people'}`, url: null }, leak: leak && n > 0 }))
  }
  const some = (n: number | null, one: string, many: string) => (n ? `${count(n)} ${n === 1 ? one : many}` : `Nobody ${one.replace(/^\S+ /, '')}`)
  add('old-leads', c.oldLeads, 'Old Leads Nobody Went Back To', `${some(c.oldLeads, 'person asked', 'people asked')} over ${QUIET_DAYS} days ago, never bought and got no contact in the last ${QUIET_DAYS} days.`, 'dates for when people were added and last contacted', true)
  add('past-customers', c.pastQuiet, 'Past Customers Nobody Asked Back', `${some(c.pastQuiet, 'person stopped', 'people stopped')} being a customer and got no contact in the last ${QUIET_DAYS} days.`, 'date for when people were last contacted', true)
  add('mixed-tags', c.conflicts, 'Tags That Disagree', `${some(c.conflicts, 'person has', 'people have')} tags that disagree with each other or with what they bought. ${count(c.loneTags ?? 0)} ${c.loneTags === 1 ? 'tag is' : 'tags are'} on one person only.`, 'tags')
  add('duplicates', c.duplicates, 'The Same Person Twice', `${count(c.duplicates ?? 0)} ${c.duplicates === 1 ? 'record repeats' : 'records repeat'} someone already in the list.`, 'email or phone')
  add('emailed-no-signup', c.emailedNoSignup, 'Emailed Without Signing Up', `${some(c.emailedNoSignup, 'person was', 'people were')} emailed although your list says they did not sign up.`, 'record of both emails sent and who signed up')
  return out
}

/** Where the research looked, as a sentence. A list of places on its own would read as an answer. */
function lookedText(looked: string): string {
  const text = `${looked.replace(/\.$/, '')}.`
  return /^(the|its|their|home|contact|website)\b/i.test(text) ? `We looked here: ${text.charAt(0).toLowerCase()}${text.slice(1)}` : `${text.charAt(0).toUpperCase()}${text.slice(1)}`
}

/** Every finding and every check without an answer, before the rep takes anything off. */
export function auditFindings(e: AuditEvidence, inputs: AuditInputs): Checked {
  const checks = CHECKS.map((c): Checked => {
    const f = e.facts.find((x) => x.field === c.field)
    if (f) return readFact(f, c.stage, c.name)
    const looked = e.unchecked.find((u) => u.field === c.field)?.looked?.replace(/^[^:.]{3,60}: /, '').trim()
    return { findings: [], notChecked: [{ name: c.name, looked: looked ? lookedText(looked) : 'We found nothing we can rely on.' }] }
  })
  const counts = ownerCounts(e, inputs)
  const counted = new Set(counts.filter((f) => f.label === 'confirmed').map((f) => f.id))
  const problems = e.problems
    .filter((p) => !(p.usual && counted.has(SETTLED_BY[p.usual] ?? '')))
    .map((p) => finding({
      id: `problem-${slug(p.problem)}`,
      stage: stageOf(p.lever, p.problem, p.usual),
      label: 'assumed',
      title: p.problem.replace(/\.$/, ''),
      detail: null,
      quote: p.quote,
      source: { name: p.basis === 'industry' ? `Usual in your industry, from ${siteName(p.source) ?? 'our research'}` : (siteName(p.source) ?? 'Our research before the call'), url: siteName(p.source) ? p.source : null },
      leak: true,
    }))
  const told = e.told ? [finding({ id: 'told', stage: stageOf(e.told.lever, e.told.quote), label: 'confirmed', title: 'What You Told Us', detail: `“${e.told.quote}”`, quote: null, source: { name: 'You, on our call', url: null }, leak: true })] : []
  const list = contactFindings(inputs.contacts)
  const all = [...counts, ...told, ...list.findings, ...checks.flatMap((c) => c.findings), ...problems]
  const seen = new Set<string>()
  const once = all.filter((f) => !seen.has(f.id) && seen.add(f.id))
  const order = (f: AuditFinding) => (f.leak ? 0 : f.label === 'ask' ? 1 : 2)
  return {
    findings: AUDIT_STAGES.flatMap((stage) => once.filter((f) => f.stage === stage).sort((a, b) => order(a) - order(b))),
    notChecked: [...checks.flatMap((c) => c.notChecked), ...list.notChecked],
  }
}

/** What each group in the list means, for a page that shows them. */
export const PEOPLE_MEANS: Record<keyof ContactCounts['stages'], { name: string; means: string }> = {
  interested: { name: 'Interested', means: 'Asked, and has not bought.' },
  active: { name: 'Active', means: `Bought in the last ${Math.round(ACTIVE_DAYS / 30.4)} months, or is tagged as active.` },
  past: { name: 'Past', means: 'Bought before that, or is tagged as past.' },
  unsorted: { name: 'Unsorted', means: 'The list does not say, or says two things.' },
}

/** The library services that fix a leak, best first. */
const FIXED_BY: Record<string, string[]> = {
  'missed-calls': ['missed-call-text', 'voice-agent'],
  'slow-replies': ['speed-to-lead', 'voice-agent'],
  'quiet-quotes': ['quote-follow-up'],
  'broken-links': ['online-booking'],
  'old-leads': ['reactivation'],
  'past-customers': ['reactivation', 'rebooking'],
}

export const hasPrice = (s: Pick<PricedService, 'price' | 'monthly'>) => s.price !== null || s.monthly != null

/** The one thing to do first: the rep's pick, else the leak with the largest cost and a priced service that works on it. */
function firstFix(findings: AuditFinding[], e: AuditEvidence, inputs: AuditInputs, services: AuditService[]): AuditFix | null {
  const priced = services.filter(hasPrice)
  const leaks = findings.filter((f) => f.leak)
  const leak = leaks.find((f) => f.id === inputs.leakId) ?? [...leaks].sort((a, b) => (b.cost?.high ?? 0) - (a.cost?.high ?? 0))[0] ?? null
  const service =
    priced.find((s) => s.id === inputs.serviceId) ??
    (FIXED_BY[leak?.id ?? ''] ?? []).flatMap((id) => priced.filter((s) => s.templateId === id))[0] ??
    e.picked.flatMap((id) => priced.filter((s) => s.id === id))[0] ??
    priced.find((s) => s.lever === 'conv' || s.lever === 'leads') ??
    priced[0]
  return service ? { serviceId: service.id, name: service.name, does: service.does || null, price: service.price, monthly: service.monthly ?? null, leak: leak && { id: leak.id, title: leak.title } } : null
}

/** The picture of the calls. A handful of test calls is not one, and neither is a count without the calls it is out of. */
function callsOf(e: AuditEvidence, inputs: AuditInputs): AuditCalls | null {
  const { phone } = inputs
  if (auditInputProblem(inputs) || phone?.from !== 'log' || !phone.total || !phone.missed) return null
  const [rate, sale] = [numberFor('rate', e, inputs), numberFor('sale', e, inputs)]
  return { total: phone.total, missed: phone.missed, period: phone.period, worth: rate && sale ? { rate, sale } : null }
}

/** Their own numbers beside published ones. A number we assumed for them is never compared, and an industry with no published number gets no row. */
function compareOf(e: AuditEvidence, inputs: AuditInputs, kept: AuditFinding[]): AuditComparison[] {
  const out: AuditComparison[] = []
  const theirs = positive(inputs.rate) ? inputs.rate : e.rate?.value
  const usual = e.usual?.rate
  if (theirs && usual)
    out.push({ id: 'rate', name: 'Enquiries That Become Customers', unit: 'share', theirs, usual: usual.value, better: 'higher', standing: standing(theirs, { usual: usual.value, better: 'higher' }), who: e.usual!.industry, source: usual.source })
  const speed = kept.some((f) => f.id === 'site_speed') ? e.facts.find((f) => f.field === 'site_speed') : null
  const seconds = speed && secondsIn(speed)
  if (seconds)
    out.push({ id: 'site_speed', name: 'Seconds Until Your Website Shows On A Phone', unit: 'seconds', theirs: seconds, usual: GOOD_SECONDS, better: 'lower', standing: seconds > GOOD_SECONDS ? 'behind' : 'ahead', who: 'Google’s guide to page speed', source: GOOD_SECONDS_SOURCE })
  return out
}

/** The page the owner gets, without what the rep took off. */
export function auditPage(e: AuditEvidence, inputs: AuditInputs, about: { from: string; to: AuditPage['to']; services: AuditService[]; fee: AuditFee | null }): AuditPage {
  const { findings, notChecked } = auditFindings(e, inputs)
  const kept = findings.filter((f) => !inputs.removed.includes(f.id))
  const calls = kept.some((f) => f.id === 'missed-calls') ? callsOf(e, inputs) : null
  const { contacts } = inputs
  const list = contacts && { list: { people: contacts.people, stages: contacts.stages, services: contacts.services } }
  return { version: 1, from: about.from, to: about.to, calls, compare: compareOf(e, inputs, kept), ...list, findings: kept, notChecked, fix: firstFix(kept, e, inputs, about.services), fee: about.fee }
}
