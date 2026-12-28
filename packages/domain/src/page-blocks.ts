/**
 * The parts of a prospect's page. A model proposes them; what is here decides
 * which are kept. A quote stays only when the owner said it word for word, a
 * share only when it is the one in that quote, and every sum is worked out from
 * numbers they gave. A part with nothing behind it is left out. Browser-safe.
 */
import { type CapacitySums, type CapacityUnit, wasSaid } from './capacity.ts'
import type { Line, Said } from './call.ts'
import { FUNNEL_KEYS, type SaidFunnel, type WaitingCost, waitingCost } from './call-funnel.ts'
import { type Comparison, type Standing, standing } from './comparisons.ts'
import { withoutAmounts } from './followup.ts'
import { FUNNEL_STAGES } from './funnel.ts'
import type { DemoKind } from './library.ts'
import type { Example } from './proof.ts'

export const BLOCK_KEYS = ['goal', 'capacity', 'leak', 'example', 'waiting', 'compare', 'tryIt', 'people', 'leftOut', 'proof', 'keeps', 'questions', 'steps'] as const
export type BlockKey = (typeof BLOCK_KEYS)[number]

export const BLOCK_NAMES: Record<BlockKey, string> = {
  goal: 'Their Goal',
  capacity: 'Their Room For More Work',
  leak: 'What Is In The Way',
  example: 'A Time It Happened',
  waiting: 'What Waiting Costs',
  compare: 'How They Compare',
  tryIt: 'Try It As A Customer',
  people: 'What Changes For Each Person',
  leftOut: 'What You Left Out',
  proof: 'An Example From Their Industry',
  keeps: 'What The Client Keeps',
  questions: 'What They May Be Wondering',
  steps: 'What Happens After Yes',
}

/** Where a part came from. For the rep only: `forProspect` takes it off. */
type Sourced = { source: string }

export const PERSON_ROLES = ['owner', 'office', 'crew'] as const
export type PersonRole = (typeof PERSON_ROLES)[number]

/** The picture that shows a person's day change: a pile of callbacks, empty hours, not knowing a number, or a phone nobody can pick up. */
export const SCENES = ['pile', 'gaps', 'number', 'phone'] as const
export type Scene = (typeof SCENES)[number]

/** What a thing left out is drawn as. `other` fits anything. */
export const LEFT_OUT_PICTURES = ['ads', 'website', 'phone', 'assistant', 'hire', 'software', 'social', 'other'] as const
export type LeftOutPicture = (typeof LEFT_OUT_PICTURES)[number]

export type Demo = { serviceId: string; service: string } & (
  | {
      kind: 'text'
      /** The text their customer gets. */
      message: string
      /** What the customer can answer. Null when they pick from example times. */
      replies: string[] | null
      /** What comes back once they answer. */
      answer: string
    }
  /** `what` is the thing being booked. */
  | { kind: 'booking'; what: string }
)

export type PageBlocks = {
  /** What they want, in their words. */
  goal?: Sourced & { quote: string }
  /** Their room for more work, as they said it. `worth` is null when they did not say. */
  capacity?: Sourced & { room: number; empty: number; worth: number | null; unit: CapacityUnit }
  /** Where customers slip away. `count` is how many a week, when their room gives one to work it out from. */
  leak?: Sourced & { quote: string; share: number; what: string; count: number | null; unit: CapacityUnit | null }
  /** One real time the problem happened, in their words. */
  example?: Sourced & { quote: string }
  /** What the gap costs while nothing changes, from numbers they said. */
  waiting?: Sourced & WaitingCost
  compare?: (Sourced & { id: string; name: string; theirs: number; usual: number; top: number | null; better: Comparison['better']; standing: Standing; who: string; year: number })[]
  /** What their customer would get, for a service on the page. Nothing in it sends or books. */
  tryIt?: (Sourced & Demo)[]
  people?: (Sourced & { role: PersonRole; scene: Scene; who: string; stops: string; starts: string })[]
  /** `picture` is missing on pages saved before there were any. */
  leftOut?: (Sourced & { name: string; why: string; picture?: LeftOutPicture })[]
  /** One example of such work and who it belongs to (`withProof`). */
  proof?: Sourced & Example
  /** The agency's own answers from its settings, word for word (`withKeeps`). */
  keeps?: (Sourced & { question: string; answer: string })[]
  /** `answer` is null when nobody has one yet. */
  questions?: (Sourced & { question: string; answer: string | null })[]
  steps?: (Sourced & { when: string | null; title: string; detail: string })[]
}

/** What the model may propose. Nothing in it is trusted until `checkBlocks`. */
export type ProposedBlocks = {
  goalQuote: string | null
  leak: { quote: string; share: number; what: string } | null
  comparisons: { id: string; share: number; quote: string }[]
  demos: { service: string; kind: DemoKind; words: string; replies: string[] | null; answer: string | null }[]
  people: { role: PersonRole; scene: Scene; who: string; quote: string; stops: string; starts: string }[]
  leftOut: { name: string; why: string; picture: LeftOutPicture; putsOff: number | null; quote: string | null }[]
  questions: { question: string; answer: string | null; quote: string | null; open: number | null }[]
  steps: { next: number; title: string; detail: string }[]
}

/** What the parts are checked against. */
export type BlockEvidence = {
  /** What the owner said, one entry a turn, with when (seconds into the recording) if known. */
  owner: { text: string; at: number | null }[]
  capacity: { sums: CapacitySums; worth: number | null; unit: CapacityUnit; quote: string; at: number } | null
  /** The real example the call notes or the live call kept. */
  example?: string | null
  /** Their enquiries and what a sale brings in, as heard on the call. */
  waiting: { funnel: SaidFunnel; sale: Said } | null
  /** What this business can be compared on. */
  comparisons: Comparison[]
  /** What puts owners in this industry off. */
  putsOff: string[]
  /** From the call notes. */
  openQuestions: string[]
  nextSteps: { step: string; when: string | null }[]
  /** The services on the page, with the demo each names. One on the page cannot also be left out. */
  services: { id: string; name: string; demo: DemoKind | 'any' | null }[]
}

/** The owner's turns: their lines in a row are one, and a rep's line ends it. */
export function ownerTurns(lines: Pick<Line, 'text' | 'at' | 'rep'>[]): BlockEvidence['owner'] {
  const turns: { text: string; at: number }[] = []
  let open = false
  for (const l of lines) {
    if (l.rep) open = false
    else if (open) turns[turns.length - 1]!.text += ` ${l.text}`
    else {
      turns.push({ text: l.text, at: l.at })
      open = true
    }
  }
  return turns
}

/** The owner's turns in a "Name: words" transcript. None when no speaker has the owner's name, so a rep is never quoted as the owner. */
export function ownerTurnsFrom(transcript: string, owner: string): BlockEvidence['owner'] {
  const first = owner.trim().toLowerCase().split(/[\s@]+/)[0]
  if (!first) return []
  return transcript.split('\n').flatMap((line) => {
    const cut = line.indexOf(': ')
    const speaker = line.slice(0, cut).trim().toLowerCase()
    return cut > 0 && speaker.split(/\s+/)[0] === first ? [{ text: line.slice(cut + 2), at: null }] : []
  })
}

const WORDS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const PARTS: [RegExp, number][] = [
  [/\bthree quarters\b/, 0.75],
  [/\btwo thirds\b/, 2 / 3],
  [/\b(?:a|one) quarter\b/, 0.25],
  [/\b(?:a|one) third\b/, 1 / 3],
  [/\bhalf\b/, 0.5],
]

const THOUSAND = ['thousand', 'grand', 'k']

/** The numbers in a quote, as digits or words. */
function numbersIn(quote: string): number[] {
  const out: number[] = []
  const tokens = quote.toLowerCase().replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?|[a-z]+/g) ?? []
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!
    const ten = TENS.indexOf(t)
    if (/^\d/.test(t)) out.push(Number(t))
    else if (ten > 1) {
      const one = WORDS.indexOf(tokens[i + 1] ?? '')
      const joined = one > 0 && one < 10
      out.push(ten * 10 + (joined ? one : 0))
      if (joined) i++
    } else if (WORDS.includes(t)) out.push(WORDS.indexOf(t))
    else if (t === 'hundred') {
      const n = out.length && out.at(-1)! < 100 ? out.pop()! * 100 : 100
      // "Four thousand five hundred" is one number.
      const joined = n < 1000 && out.length > 0 && out.at(-1)! >= 1000 && out.at(-1)! % 1000 === 0
      out.push(joined ? out.pop()! + n : n)
    } else if (THOUSAND.includes(t)) out.push(out.length && out.at(-1)! < 1000 ? out.pop()! * 1000 : 1000)
  }
  return out
}

/** Every share a quote can mean: "25%", "one in four", "a quarter", "36 of the 60", and what each leaves over. */
export function sharesIn(quote: string): number[] {
  const q = quote.toLowerCase().replace(/[-–]/g, ' ')
  const found = PARTS.flatMap(([re, n]) => (re.test(q) ? [n] : []))
  const numbers = numbersIn(q)
  if (/%|percent/.test(q)) found.push(...numbers.filter((n) => n <= 100).map((n) => n / 100))
  for (const a of numbers) for (const b of numbers) if (a < b) found.push(a / b)
  return found.flatMap((n) => [n, 1 - n])
}

const isIn = (share: number, quote: string) => share > 0 && share < 1 && sharesIn(quote).some((s) => Math.abs(s - share) < 0.006)

/** The days a week a quote names without a number. */
const DAYS_NAMED: [RegExp, number][] = [
  [/\b(?:every|all) day|seven days|\bmon(?:day)? (?:to|through|till) sun/, 7],
  [/\bmon(?:day)? (?:to|through|till) sat/, 6],
  [/\bmon(?:day)? (?:to|through|till) fri|\bweekdays\b/, 5],
]

const daysIn = (quote: string) => {
  const q = quote.toLowerCase().replace(/[-–]/g, ' ')
  return [...numbersIn(q), ...DAYS_NAMED.flatMap(([re, n]) => (re.test(q) ? [n] : []))]
}

const clock = (at: number) => `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(Math.floor(at % 60)).padStart(2, '0')}`

/** What the gap costs, when every number in the sum is in the owner's own words. One that is not leaves the whole sum out. */
function waitingFrom({ funnel, sale }: NonNullable<BlockEvidence['waiting']>, said: (quote: string) => string | null): PageBlocks['waiting'] | null {
  const from = said(sale.quote)
  if (!from || !numbersIn(sale.quote).includes(sale.value)) return null
  const { enquiries, workdays } = funnel
  if (!enquiries || !numbersIn(enquiries.quote).includes(enquiries.value)) return null
  const inQuote = (n: Said) => (n.value === 1 ? /\b(all|every\w*|always)\b|100/i.test(n.quote) : isIn(n.value, n.quote))
  if (FUNNEL_STAGES.some((s) => funnel[s] && !inQuote(funnel[s]))) return null
  const { workdays: _days, ...rest } = funnel
  const cost = waitingCost(workdays && daysIn(workdays.quote).includes(workdays.value) ? funnel : rest, sale.value)
  if (!cost) return null
  // A number carried over from an earlier call has no time in this one.
  const heard = [enquiries, ...FUNNEL_KEYS.flatMap((k) => (funnel[k] && (k === 'workdays' ? cost.amount.day !== null : FUNNEL_STAGES.some((s) => s === k)) ? [funnel[k]] : []))]
  const quotes = heard.map((n) => said(n.quote) ?? `${n.at ? `Call ${clock(n.at)}` : 'An earlier call'}: “${n.quote}”`)
  return { ...cost, source: [...new Set([...quotes, from])].join('. ') }
}

/** Keeps what the evidence supports, with where it came from. */
export function checkBlocks(p: ProposedBlocks, e: BlockEvidence): PageBlocks {
  const text = (t: string, max: number) => withoutAmounts(t.trim()).slice(0, max)
  /** "Call 09:48: “…”" when the owner said it, else null. */
  const said = (quote: string | null): string | null => {
    const turn = quote && e.owner.find((o) => wasSaid(quote, [o.text]))
    return turn ? `Call${turn.at === null ? '' : ` ${clock(turn.at)}`}: “${quote!.trim()}”` : null
  }
  const out: PageBlocks = {}

  const goal = said(p.goalQuote)
  if (goal) out.goal = { quote: p.goalQuote!.trim(), source: goal }

  const room = e.capacity
  if (room) {
    const { sums, worth, unit } = room
    out.capacity = { room: sums.room, empty: sums.empty, worth, unit, source: `Call ${clock(room.at)}: “${room.quote}”` }
  }

  const leak = p.leak && said(p.leak.quote)
  const what = p.leak ? text(p.leak.what, 160) : ''
  if (p.leak && leak && what && isIn(p.leak.share, p.leak.quote)) {
    const weekly = room && room.unit.per === 'week' ? room : null
    const count = weekly ? Math.floor(weekly.sums.taken * p.leak.share) : null
    out.leak = {
      quote: p.leak.quote.trim(),
      share: p.leak.share,
      what,
      count: count || null,
      unit: weekly?.unit ?? null,
      source: count && weekly ? `${leak}. Worked out: ${weekly.sums.room} less ${weekly.sums.empty} empty is ${weekly.sums.taken}, and that share of them is about ${count}.` : leak,
    }
  }

  const example = said(e.example ?? null)
  // Their words already stand on the page when the leak quotes them.
  if (example && !(out.leak && wasSaid(e.example!, [out.leak.quote]))) out.example = { quote: e.example!.trim(), source: example }
  const waiting = e.waiting && waitingFrom(e.waiting, said)
  if (waiting) out.waiting = waiting

  const seen = new Set<string>()
  const compare = p.comparisons.flatMap((c) => {
    const known = e.comparisons.find((k) => k.id === c.id)
    const from = said(c.quote)
    if (!known || !from || seen.has(c.id) || !isIn(c.share, c.quote)) return []
    seen.add(c.id)
    const { id, name, usual, top, better, who, year } = known
    return [{ id, name, theirs: c.share, usual, top, better, standing: standing(c.share, known), who, year, source: `${from}. Usual: ${who}, ${year}, ${known.source}` }]
  })
  if (compare.length) out.compare = compare

  // One of each kind at most: a second text conversation shows the owner nothing new.
  const kinds = new Set<DemoKind>()
  const tryIt = p.demos.flatMap((d): NonNullable<PageBlocks['tryIt']> => {
    const s = e.services.find((x) => x.id === d.service)
    const words = text(d.words, 320)
    if (!s || !words || kinds.has(d.kind) || (s.demo !== 'any' && s.demo !== d.kind)) return []
    const base = { serviceId: s.id, service: s.name, source: `Written for ${s.name}: “${words}”` }
    if (d.kind === 'booking') {
      kinds.add(d.kind)
      return [{ ...base, kind: d.kind, what: words.slice(0, 80) }]
    }
    const answer = text(d.answer ?? '', 240)
    const replies = d.replies && d.replies.map((r) => text(r, 40)).filter(Boolean).slice(0, 3)
    if (!answer || replies?.length === 0) return []
    kinds.add(d.kind)
    return [{ ...base, kind: d.kind, message: words, replies, answer, source: `${base.source}, then “${answer}”` }]
  })
  if (tryIt.length) out.tryIt = tryIt

  const roles = new Set<PersonRole>()
  const people = p.people.flatMap((x) => {
    const from = said(x.quote)
    const [who, stops, starts] = [text(x.who, 60), text(x.stops, 160), text(x.starts, 160)]
    if (!from || !who || !stops || !starts || roles.has(x.role)) return []
    roles.add(x.role)
    return [{ role: x.role, scene: x.scene, who, stops, starts, source: from }]
  })
  if (people.length) out.people = people

  const onPage = new Set(e.services.map((s) => s.name.toLowerCase()))
  const leftOut = p.leftOut.flatMap((x) => {
    const puts = x.putsOff === null ? undefined : e.putsOff[x.putsOff]
    const from = said(x.quote) ?? (puts ? `What puts owners in this industry off: ${puts}` : null)
    const [name, why] = [text(x.name, 60), text(x.why, 240)]
    return from && name && why && !onPage.has(name.toLowerCase()) ? [{ name, why, picture: x.picture, source: from }] : []
  })
  if (leftOut.length) out.leftOut = leftOut.slice(0, 3)

  const questions = p.questions.flatMap((x) => {
    const open = x.open === null ? undefined : e.openQuestions[x.open]
    const from = said(x.quote) ?? (open ? `Left open in the call notes: ${open}` : null)
    const question = text(x.question, 160)
    return from && question ? [{ question, answer: (x.answer && text(x.answer, 500)) || null, source: from }] : []
  })
  if (questions.length) out.questions = questions.slice(0, 5)

  const steps = p.steps.flatMap((x) => {
    const next = e.nextSteps[x.next]
    const [title, detail] = [text(x.title, 80), text(x.detail, 240)]
    return next && title ? [{ when: next.when, title, detail, source: `Agreed on the call: ${next.step}` }] : []
  })
  if (steps.length) out.steps = steps.slice(0, 4)

  return out
}

type Bare<T> = T extends unknown ? Omit<T, 'source'> : never
type Unsourced<T> = T extends (infer U)[] ? Bare<U>[] : Bare<T>
/** The parts as the prospect gets them. */
export type ProspectBlocks = { [K in BlockKey]?: Unsourced<NonNullable<PageBlocks[K]>> }

/** The parts a prospect may see: the hidden ones gone, and no word on where any came from. */
export function forProspect(blocks: PageBlocks, hidden: BlockKey[] = []): ProspectBlocks {
  const strip = ({ source: _source, ...rest }: Sourced) => rest
  return Object.fromEntries(
    BLOCK_KEYS.flatMap((k) => {
      const b = blocks[k]
      return b && !hidden.includes(k) ? [[k, Array.isArray(b) ? b.map(strip) : strip(b)]] : []
    }),
  ) as ProspectBlocks
}

/** The parts, without the demo of a service that is no longer on the page. */
export function withDemosOf(blocks: PageBlocks, serviceIds: string[]): PageBlocks {
  const { tryIt, ...rest } = blocks
  const left = tryIt?.filter((d) => serviceIds.includes(d.serviceId))
  return left?.length ? { ...rest, tryIt: left } : rest
}

/** Where each part came from, for the rep. */
export function blockSources(blocks: PageBlocks): { key: BlockKey; name: string; sources: string[] }[] {
  return BLOCK_KEYS.flatMap((key) => {
    const b = blocks[key]
    return b ? [{ key, name: BLOCK_NAMES[key], sources: (Array.isArray(b) ? b : [b]).map((x) => x.source) }] : []
  })
}

/** What filling some of the empty room brings in over a month, before costs. Null when its worth was not said or it does not repeat each week. */
export function filledMonthly(c: Pick<NonNullable<PageBlocks['capacity']>, 'worth' | 'unit'>, filled: number): number | null {
  return c.worth === null || c.unit.per === 'once' ? null : (filled * c.worth * 52) / 12
}

/** The week by which filling that many a week has added up to a one-time price, after any monthly price. Null when it never does. */
export function weekItAddsUp(c: Pick<NonNullable<PageBlocks['capacity']>, 'worth' | 'unit'>, filled: number, price: number, monthly = 0): number | null {
  if (!c.worth || c.unit.per === 'once' || filled <= 0 || price <= 0) return null
  const left = filled * c.worth - (monthly * 12) / 52
  return left > 0 ? Math.ceil(price / left) : null
}
