/**
 * The pushback a business is most likely to raise, picked before the call so the
 * rep can settle it before a price is named. Code picks them, from what the
 * research found, what puts owners in the industry off, and what is common
 * everywhere. What to ask early is fixed text by kind. Browser-safe.
 */
import type { CallState } from './call.ts'
import { wasSaid } from './capacity.ts'
import { type PushbackKind, PUSHBACKS } from './pushback.ts'
import type { Report, ReportFact } from './report.ts'

/** One likely pushback and the reason it was picked for this business. */
export type LikelyPushback = { kind: PushbackKind; why: string }

/** How many a report picks. */
export const LIKELY_COUNT = 3
/** How many of them may rest on the research, so the industry has a say too. */
const FROM_RESEARCH = 2

/** The pushback behind each thing that puts owners off. One that fits none is not here. */
export const PUTS_OFF_KINDS: Record<string, PushbackKind> = {
  'Lead counts that include spam calls': 'price',
  'Software the crew and office have not agreed to use': 'staff',
  'Pushy sign-today discounts': 'think',
  'Reports that look good while the phone stays quiet': 'price',
  'AI answering callers, offered first': 'trust',
  'New software on top of messy books': 'later',
  'Being pushed to turn plumbers into salespeople': 'staff',
  'AI talking to customers, offered first': 'trust',
  'A fast change to pay or pricing': 'later',
  'Leads that do not fit their area or language': 'price',
  'Sounding like a high-pressure rep': 'think',
  'Marketing they cannot measure': 'price',
  'Outsiders or AI voices handling patient calls': 'trust',
  'Feeling sold to': 'think',
  'Marketing that ignores who lives nearby': 'price',
  'Paying early for AI that has not been proven in an office like theirs': 'trust',
  'Big income promises': 'think',
  'Long reports with no help doing the work': 'rely',
  'Vendors who are slow to respond': 'rely',
  'Case counts with no word on what each case returned': 'price',
  'Phone trees': 'trust',
  'Agencies that count cases, not what they return': 'price',
  'Another subscription': 'price',
  'Promises of a number of leads': 'think',
  'Messages that sound like a bot': 'trust',
  'Software that adds one more report': 'cheaper',
  'A hard switch to a new till': 'later',
  'Talk of easy growth': 'think',
  'A sales talk centered on price': 'price',
  'One more tool that does not connect to the rest': 'cheaper',
  'AI voices speaking to landlords': 'trust',
  'Get-rich-quick talk': 'think',
  'Marketing they cannot check': 'price',
  'Talk of replacing their staff': 'staff',
  'Agencies that go quiet after the first month': 'rely',
  'Ad spend with no bookings to show': 'price',
  'Scheduling software that cannot handle a second crew': 'cheaper',
  'Outsiders who take a percentage': 'price',
  'Being charged to share their own data': 'rely',
  'Easy-income promises': 'think',
  'Being told to replace their scheduling software': 'cheaper',
  'Tools that take months to put in': 'later',
  'Promises that are not kept after they gave their time': 'rely',
  'Being told their bills are too high': 'price',
  'Anyone who sounds like they want to buy the company': 'think',
  'Surprise bills': 'price',
  "Sums that make the salesperson's product look best": 'price',
  'Leads that do not fit their work or area': 'price',
  'Work they would not understand or could not take over': 'rely',
  'Being locked in through a domain, hosting or missing notes': 'rely',
  'Fast financing with high fees': 'price',
}

/** Common in any industry, used when the research and the industry give fewer than three. */
const COMMON: LikelyPushback[] = [
  { kind: 'think', why: 'Common in any industry when a call ends before the owner says what they are unsure about.' },
  { kind: 'price', why: 'Common in any industry when a price comes before the owner says what the problem costs them.' },
  { kind: 'decider', why: 'Common in any industry when nobody has asked who else has a say.' },
]

const SHARED = /\b(?:family[- ](?:owned|run|operated)|husband[- ]and[- ]wife|father[- ]and[- ]son|co-?owned|co-?founders?|two (?:brothers|sisters|partners))\b/i

const items = (f: ReportFact | undefined) => (Array.isArray(f?.value) ? f.value : typeof f?.value === 'string' ? [f.value] : []).filter((x) => x && !/^(no|none|not)\b/i.test(x))

/** What the research says about how this owner may hold back. */
function fromResearch(facts: ReportFact[]): LikelyPushback[] {
  const of = (field: string) => facts.find((f) => f.field === field)
  const shared = [of('company_description'), of('review_themes')].flatMap((f) => [...items(f), f?.quote ?? '']).join(' ').match(SHARED)?.[0].trim()
  const tools = items(of('tools_used'))
  const roles = items(of('hiring'))
  return [
    ...(shared ? [{ kind: 'decider' as const, why: `The research found “${shared}”, so more than one person may have a say.` }] : []),
    ...(tools.length ? [{ kind: 'cheaper' as const, why: `They already use ${tools.slice(0, 2).join(' and ')}, and may expect a tool they have to do it.` }] : []),
    ...(roles.length ? [{ kind: 'staff' as const, why: `They are hiring now (${roles.slice(0, 2).join(', ')}), so they may ask what this means for their team.` }] : []),
  ]
}

/** The three most likely for this business: what the research shows, then the industry, then what is common everywhere. One of each kind. */
export function likelyPushbacks(facts: ReportFact[], putsOff: string[] = []): LikelyPushback[] {
  const industry = putsOff.flatMap((x) => (PUTS_OFF_KINDS[x] ? [{ kind: PUTS_OFF_KINDS[x], why: `What puts owners in this industry off: ${x}.` }] : []))
  const out: LikelyPushback[] = []
  for (const p of [...fromResearch(facts).slice(0, FROM_RESEARCH), ...industry, ...COMMON]) {
    if (out.length < LIKELY_COUNT && !out.some((o) => o.kind === p.kind)) out.push(p)
  }
  return out
}

/** A report's likely pushbacks with what to show for each. None on older reports. */
export const likelyIn = (report: Pick<Report, 'pushbacks'>) => (report.pushbacks ?? []).flatMap((p) => (PUSHBACKS[p.kind] ? [{ ...p, name: PUSHBACKS[p.kind].name, early: PUSHBACKS[p.kind].early }] : []))

/** The pushbacks dealt with on the call: raised by the owner, asked about by the rep, or answered in other words. */
export function settledPushbacks(s: Pick<CallState, 'transcript' | 'pushbacks' | 'decider' | 'settled' | 'confirmed'>): Set<PushbackKind> {
  const rep = s.transcript.filter((l) => l.rep).map((l) => l.text)
  const asked = (Object.keys(PUSHBACKS) as PushbackKind[]).filter((k) => wasSaid(PUSHBACKS[k].early, rep))
  return new Set([...(s.settled ?? []), ...(s.pushbacks ?? []).map((p) => p.kind), ...asked, ...(s.decider || s.confirmed?.some((c) => c.key === 'decider') ? (['decider'] as const) : [])])
}

/** The likely pushback to settle next on the call, as a question to ask now. Null when none is left. */
export function settleEarly(s: Pick<CallState, 'transcript' | 'pushbacks' | 'decider' | 'settled' | 'likely' | 'confirmed'>): { name: string; ask: string; why: string } | null {
  const settled = settledPushbacks(s)
  const next = s.likely?.find((p) => PUSHBACKS[p.kind] && !settled.has(p.kind))
  return next ? { name: `Before They Say It: ${PUSHBACKS[next.kind].name}`, ask: PUSHBACKS[next.kind].early, why: next.why } : null
}
