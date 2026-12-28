/**
 * The numbers a report asks the rep to confirm: one row for each input of the
 * funnel, with what is usual and where that comes from, what one enquiry and one
 * customer are worth on those numbers, and the part of the business to look at
 * first. Every figure is an estimate until the owner says theirs. Browser-safe.
 */
import { customerValue, FUNNEL_STAGES, funnel, type FunnelStage } from './funnel.ts'
import { type Figure, type FunnelNumbers, funnelNumbersFor, type Range } from './funnel-numbers.ts'
import { money, percent } from './format.ts'
import { LEVER_INFO, type Lever, type NumberKey, publishedValues, type UsualValues } from './levers.ts'
import { PLAYBOOK_TEMPLATES } from './library.ts'
import { NUMBER_QUESTIONS } from './practice.ts'
import type { Problem } from './report.ts'

/** The parts of a business a problem sits in or a fix works on: the way an enquiry travels, then what a sale is worth. */
export const WORK_STAGES = ['enquiries', ...FUNNEL_STAGES, 'stay', 'sale', 'margin'] as const
export type WorkStage = (typeof WORK_STAGES)[number]

/** Each stage's name, and the levers it belongs to: its own first. A missed call is a lead lost before anyone spoke to it. */
export const STAGE_INFO: Record<WorkStage, { name: string; levers: [Lever, ...Lever[]] }> = {
  enquiries: { name: 'Getting Enquiries', levers: ['leads'] },
  reached: { name: 'Getting Back To Enquiries', levers: ['conv', 'leads'] },
  booked: { name: 'Getting Enquiries Booked', levers: ['conv'] },
  showed: { name: 'Getting Bookings To Show Up', levers: ['conv'] },
  closed: { name: 'Turning Quotes Into Sales', levers: ['conv'] },
  stay: { name: 'Bringing Customers Back', levers: ['tx'] },
  sale: { name: LEVER_INFO.sale.name, levers: ['sale'] },
  margin: { name: LEVER_INFO.margin.name, levers: ['margin'] },
}

/** A problem's stage when it fits its lever; else the only stage its lever has, or null when it has several. */
export function stageFor(lever: Lever, stage: WorkStage | null | undefined): WorkStage | null {
  if (stage && STAGE_INFO[stage].levers.includes(lever)) return stage
  const own = WORK_STAGES.filter((s) => STAGE_INFO[s].levers[0] === lever)
  return own.length === 1 ? own[0]! : null
}

export type WorksheetKey = Exclude<NumberKey, 'conv'> | FunnelStage

export const WORKSHEET_KEYS = ['leads', ...FUNNEL_STAGES, 'sale', 'tx', 'stay', 'existing', 'margin'] as const satisfies WorksheetKey[]

export const WORKSHEET_NAMES: Record<WorksheetKey, string> = {
  leads: 'Enquiries',
  reached: 'Get An Answer',
  booked: 'Book',
  showed: 'Show Up',
  closed: 'Buy',
  sale: 'Average Sale',
  tx: 'Purchases A Year',
  stay: 'Stay Each Year',
  existing: 'Customers Today',
  margin: 'Kept From Each Sale',
}

const QUESTIONS: Record<WorksheetKey, string> = {
  ...NUMBER_QUESTIONS,
  reached: 'Out of ten people who get in touch, how many do you end up speaking to?',
  booked: 'Of the people you speak to, how many book a visit, a quote or an appointment?',
  showed: 'Of the ones who book, how many are there when the time comes?',
  closed: 'Of the people you see or quote, how many go ahead?',
}

/** A page an estimate was read on. */
export type EstimateSource = { label: string; url: string }

/** `library`: published. `playbook`: the org set it. `estimate`: usual for the industry, with no page behind it. */
export type EstimateBasis = 'library' | 'playbook' | 'estimate'

export type Estimate = Range & { basis: EstimateBasis; sources: EstimateSource[] }

export type WorksheetRow = {
  key: WorksheetKey
  question: string
  /** Null when nobody publishes it. Enquiries are for a year; a stage's is a share of those at the stage before. */
  usual: Estimate | null
  /** Who was measured. */
  who?: string
  /** Set when a later stage's share is of all enquiries instead. */
  ofAll?: true
  /** What each kind of work sells for. */
  prices?: (Range & { name: string; source: EstimateSource })[]
  /** What the research measured that bears on it, such as the ads they run or how their reviews move. */
  seen?: { text: string; source: string | null }[]
}

export type Worksheet = {
  rows: WorksheetRow[]
  /** What one enquiry is worth on average, whether or not it buys. Null while the sale or the share who buy is not known. */
  enquiryValue: Estimate | null
  /** What one customer is worth: for the years they stay, or for the first year when nobody publishes how long that is. */
  customerValue: (Estimate & { firstYear: boolean }) | null
}

export type WorksheetInput = {
  /** The shared library's industry and kind of business, by id. Null outside the library. */
  playbookId: string | null
  kind: string | null
  /** The org's numbers for it. Left out, the library's own are used. */
  values?: UsualValues | null
  sources?: Partial<Record<NumberKey, string | null>>
  /** What the research found, by checklist item. */
  facts?: { field: string; value: string | number | boolean | string[]; source: string | null }[]
}

const pages = (f: Figure): EstimateSource[] => f.sources.map((s) => ({ label: `${s.publisher}, ${s.year}`, url: s.url }))
const published = (f: Figure): Estimate => ({ low: f.low, high: f.high, basis: 'library', sources: pages(f) })
const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, '')

/** Two estimates worked together: only as sure as the less sure one. */
function join(range: Range, from: Estimate[]): Estimate {
  const sources = from.flatMap((e) => e.sources).filter((s, i, all) => all.findIndex((x) => x.url === s.url) === i)
  const basis = (['estimate', 'playbook', 'library'] as const).find((b) => from.some((e) => e.basis === b)) ?? 'estimate'
  return { ...range, basis, sources }
}

/** Each stage's share of all enquiries, for the stages whose published rates lead back to one. */
export function sharesOfAll(rates: FunnelNumbers['rates']): Partial<Record<FunnelStage, Estimate>> {
  const all: Partial<Record<FunnelStage, Estimate>> = {}
  for (const stage of FUNNEL_STAGES) {
    const r = rates[stage]
    if (!r) continue
    // Nobody publishes how many show up in most trades: those who booked stand in for them.
    const before = r.from === 'enquiry' ? null : (all[r.from] ?? (r.from === 'showed' ? all.booked : undefined))
    if (before === undefined) continue
    all[stage] = before ? join({ low: before.low * r.low, high: before.high * r.high }, [before, published(r)]) : published(r)
  }
  return all
}

/** The stage that loses the largest share of those who get to it, on the published rates: winning part of a gap back adds the most there. */
export function weakestStage(numbers: FunnelNumbers): FunnelStage | null {
  const all = sharesOfAll(numbers.rates)
  let before = 1
  let weakest: { stage: FunnelStage; share: number } | null = null
  for (const stage of FUNNEL_STAGES) {
    const e = all[stage]
    if (!e) continue
    const through = (e.low + e.high) / 2
    const share = through / before
    if (!weakest || share < weakest.share) weakest = { stage, share }
    before = through
  }
  return weakest?.stage ?? null
}

/** The stage most problems point to: this business's own count first, then the industry's, then the earliest stage. */
export function stageOfProblems(problems: Problem[]): WorkStage | null {
  const count = (stage: WorkStage, own: boolean) => problems.filter((p) => stageFor(p.lever, p.stage) === stage && (!own || p.basis === 'business')).length
  const found = WORK_STAGES.filter((s) => count(s, false) > 0)
  return found.sort((a, b) => count(b, true) - count(a, true) || count(b, false) - count(a, false))[0] ?? null
}

const text = (v: string | number | boolean | string[]) => (Array.isArray(v) ? v.join(', ') : String(v))

/** The worksheet for one business. */
export function worksheet({ playbookId, kind, values, sources, facts = [] }: WorksheetInput): Worksheet {
  const template = PLAYBOOK_TEMPLATES.find((p) => p.id === playbookId)
  const own = template?.variants?.find((v) => v.id === kind) ?? template
  const numbers = playbookId === null ? null : funnelNumbersFor(playbookId, kind)
  const usual = publishedValues(values ?? own?.values ?? ({} as UsualValues))
  const library = publishedValues(own?.values ?? ({} as UsualValues))
  const usualPages: Partial<Record<NumberKey, string | null>> = (values ? sources : own?.sources) ?? {}

  /** The playbook's number: the org's when it differs from the library's, else published or estimated. */
  const ofPlaybook = (key: NumberKey): Estimate | null => {
    const n = usual[key]
    if (n === undefined) return null
    const page = usualPages[key]
    const basis: EstimateBasis = n !== library[key] ? 'playbook' : page ? 'library' : 'estimate'
    return { low: n, high: n, basis, sources: page ? [{ label: hostOf(page), url: page }] : [] }
  }
  const orEstimate = (key: NumberKey, figure: Figure | null | undefined): Estimate | null => {
    const mine = ofPlaybook(key)
    return figure && (!mine || mine.basis === 'estimate') ? published(figure) : mine
  }

  const kept = numbers?.yearsKept ?? null
  const estimates: Record<Exclude<WorksheetKey, FunnelStage>, Estimate | null> = {
    leads: ofPlaybook('leads'),
    // The first kind of work listed is the industry's main one.
    sale: orEstimate('sale', numbers?.sales[0]),
    tx: orEstimate('tx', numbers?.purchasesPerYear),
    stay: orEstimate('stay', kept && { ...kept, low: 1 - 1 / kept.low, high: 1 - 1 / kept.high }),
    existing: ofPlaybook('existing'),
    margin: ofPlaybook('margin'),
  }

  const found = (field: string) => facts.filter((f) => f.field === field).map((f) => ({ text: text(f.value), source: f.source }))
  const ads = found('google_ads')
  const cost = numbers?.costPerLead
  const seen = [
    ...ads,
    // What an enquiry costs matters only to a business that pays for them.
    ...(ads.length && cost ? [{ text: `One enquiry usually costs ${rangeText('sale', cost)}. ${cost.who}.`, source: cost.sources[0]!.url }] : []),
    ...found('rating'),
  ]

  const rows = WORKSHEET_KEYS.map((key): WorksheetRow => {
    const question = QUESTIONS[key]
    if (isStage(key)) {
      const r = numbers?.rates[key]
      return { key, question, usual: r ? published(r) : null, ...(r && { who: r.who, ...(key !== 'reached' && r.from === 'enquiry' && { ofAll: true as const }) }) }
    }
    return {
      key,
      question,
      usual: estimates[key],
      ...(key === 'leads' && seen.length && { seen }),
      ...(key === 'sale' && numbers?.sales.length && { prices: numbers.sales.map(({ name, low, high, sources: [s] }) => ({ name, low, high, source: { label: `${s!.publisher}, ${s!.year}`, url: s!.url } })) }),
    }
  })

  const conv = ofPlaybook('conv')
  // The org's own share who buy wins, then the published stages, then the industry's estimate.
  const buys = conv?.basis === 'playbook' ? conv : ((numbers && sharesOfAll(numbers.rates).closed) ?? conv)
  const { sale, tx, stay } = estimates
  const perEnquiry = (share: number, worth: number) => funnel({ enquiries: { count: 1, per: 'year' }, workdaysPerWeek: 5, rates: { closed: share }, sale: worth }).enquiryValue
  // Everyone staying forever is no number of years, so only a share below 1 gives one.
  const years = stay && stay.high < 1 ? { low: 1 / (1 - stay.low), high: 1 / (1 - stay.high) } : { low: 1, high: 1 }
  const firstYear = !stay || stay.high >= 1
  // A customer bought at least once, however rarely they come back.
  return {
    rows,
    enquiryValue: sale && buys && join({ low: perEnquiry(buys.low, sale.low), high: perEnquiry(buys.high, sale.high) }, [sale, buys]),
    customerValue:
      sale && tx
        ? {
            ...join(
              {
                low: Math.max(sale.low, customerValue({ sale: sale.low, purchasesPerYear: tx.low, years: years.low })),
                high: Math.max(sale.high, customerValue({ sale: sale.high, purchasesPerYear: tx.high, years: years.high })),
              },
              [sale, tx, ...(firstYear ? [] : [stay!])],
            ),
            firstYear,
          }
        : null,
  }
}

const isStage = (key: WorksheetKey): key is FunnelStage => (FUNNEL_STAGES as readonly string[]).includes(key)

/** Three figures at most: an estimate never looks exact. */
const rounded = (n: number) => Number(n.toPrecision(3))

const one = (key: WorksheetKey, n: number): string => {
  if (key === 'sale') return money(n)
  if (key === 'tx') return n.toLocaleString('en-US', { maximumFractionDigits: 1 })
  // Owners count enquiries by the month.
  if (key === 'leads') return rounded(n / 12).toLocaleString('en-US', { maximumFractionDigits: 0 })
  if (key === 'existing') return Math.round(n).toLocaleString('en-US')
  return percent(n)
}

/** A usual number as a rep reads it: "$7,500 to $14,000", "38%", "90 a month". */
export function rangeText(key: WorksheetKey, { low, high }: Range): string {
  const [a, b] = [one(key, low), one(key, high)]
  return `${a === b ? a : `${a} to ${b}`}${key === 'leads' ? ' a month' : ''}`
}

/** What an enquiry or a customer is worth, rounded: it is worked out from estimates. */
export const worthText = ({ low, high }: Range): string => rangeText('sale', { low: rounded(low), high: rounded(high) })

/** A row's usual number, or null when nobody publishes one. */
export const usualText = ({ key, usual, ofAll }: Pick<WorksheetRow, 'key' | 'usual' | 'ofAll'>): string | null => usual && `${rangeText(key, usual)}${ofAll ? ' of all enquiries' : ''}`

/** Where an estimate comes from, in a few words. */
export function basisText({ basis, sources }: Pick<Estimate, 'basis' | 'sources'>): string {
  if (basis === 'playbook') return 'Your Playbook'
  return basis === 'library' ? sources.map((s) => s.label).join('; ') : 'Industry Estimate'
}
