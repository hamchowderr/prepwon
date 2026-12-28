/**
 * The before and after a rep can put on the prospect's screen: what a customer
 * gets today, in words the research read, and what they would get with one of
 * the org's services. Picked and worded by code, so nothing in it is made up
 * about the business and no amount of money is ever on it.
 */
import { withoutAmounts } from './followup.ts'
import type { Lever } from './levers.ts'
import type { Demo } from './page-blocks.ts'
import type { Problem, ServiceOption } from './report.ts'

export type Better = {
  /** The business it is about, by name. */
  business: string
  service: string
  /** Words the research read about this business, and the page they are on. Null when it read none that fit. */
  before: { quote: string; source: string } | null
  /** Something to try, or what the service does when there is nothing to try. */
  after: Demo | { kind: 'words'; does: string }
}

type Example = { hears: RegExp; demo?: (business: string) => { kind: 'text'; message: string; replies: string[] | null; answer: string } | { kind: 'booking'; what: string } }

const BOOKED = 'Thank you, that time is yours. See you then.'

/** Per service template: the words in a finding it answers, and the example a customer would get. */
export const BETTER_EXAMPLES: Record<string, Example> = {
  'speed-to-lead': {
    hears: /\b(form|enquir\w*|inquir\w*|respon\w*|repl\w*|business days?|get back|wait\w*)\b/i,
    demo: (b) => ({ kind: 'text', message: `Hi, this is ${b}. Thanks for getting in touch. We can help with that. Which time suits you?`, replies: null, answer: BOOKED }),
  },
  'missed-call-text': {
    hears: /\b(calls?|called|phones?|voicemail|answer\w*|leave a message)\b/i,
    demo: (b) => ({ kind: 'text', message: `Hi, this is ${b}. Sorry we missed your call. Which time suits you?`, replies: null, answer: BOOKED }),
  },
  'voice-agent': { hears: /\b(calls?|phones?|voicemail|hours|evenings?|weekends?|closed|leave a message)\b/i },
  'online-booking': {
    hears: /\b(book\w*|schedul\w*|appointments?|call to|calling)\b/i,
    demo: (b) => ({ kind: 'booking', what: `Book a time with ${b}` }),
  },
  'quote-follow-up': {
    hears: /\b(quotes?|estimates?|proposals?|follow\w*)\b/i,
    demo: (b) => ({ kind: 'text', message: `Hi, this is ${b}. Did you get a chance to look at the quote we sent?`, replies: ['Yes, I have a question', 'Not yet'], answer: 'Thanks for letting us know. We will call you today to go through it with you.' }),
  },
  reactivation: {
    hears: /\b(past|old|previous|former|come back|return\w*)\b/i,
    demo: (b) => ({ kind: 'text', message: `Hi, this is ${b}. It has been a while. Is there anything we can help you with?`, replies: ['Yes, please', 'Not right now'], answer: 'Thanks for letting us know. We are here when you need us.' }),
  },
  rebooking: {
    hears: /\b(remind\w*|maintenance|next (visit|appointment|service)|due|regular\w*|rebook\w*)\b/i,
    demo: (b) => ({ kind: 'text', message: `Hi, this is ${b}. You are due for your next visit. Which time suits you?`, replies: null, answer: BOOKED }),
  },
  'review-requests': {
    hears: /\b(reviews?|ratings?|stars?)\b/i,
    demo: (b) => ({ kind: 'text', message: `Thanks for choosing ${b}. How did we do?`, replies: ['Great', 'It could be better'], answer: 'Thank you for telling us. Would you put that in a short review? Here is the link.' }),
  },
  'tiered-options': { hears: /\b(options?|packages?|choices?)\b/i },
  'crm-reporting': { hears: /\b(spreadsheets?|report\w*|track\w*)\b/i },
  'admin-automation': { hears: /\b(paper\w*|manual\w*|by hand|spreadsheets?|data entry)\b/i },
}

const exampleOf = (s: ServiceOption) => (s.templateId ? BETTER_EXAMPLES[s.templateId] : undefined)
const startsAt = (s: ServiceOption) => s.price ?? (s.monthly == null ? Infinity : 0)

/**
 * The example for the most likely gap. `problems` and `lever` come from the
 * report, the focus lever's problems first. A service that answers what was
 * found comes before one that only moves the same lever, and one the prospect
 * can try before one that is only described. Null when no service fits.
 */
export function betterVersion({ business, problems, lever, services }: { business: string | null; problems: Problem[]; lever: Lever | null; services: ServiceOption[] }): Better | null {
  if (!business) return null
  // What is usual in the industry was not found at this business, and a quote with a price in it is not for this screen.
  const found = problems.filter((p) => p.basis === 'business' && withoutAmounts(p.quote) === p.quote.trim())
  const told = services.filter((s) => withoutAmounts(s.name) === s.name.trim()).filter((s) => exampleOf(s)?.demo || withoutAmounts(s.does ?? ''))
  const sorted = [...told].sort((a, b) => Number(!exampleOf(a)?.demo) - Number(!exampleOf(b)?.demo) || startsAt(a) - startsAt(b) || a.name.localeCompare(b.name))
  const pairs = found.flatMap((problem) => sorted.map((service) => ({ problem, service, same: service.lever === problem.lever, answers: !!exampleOf(service)?.hears.test(`${problem.problem} ${problem.quote}`) })))
  const pair = pairs.find((p) => p.answers && p.same) ?? pairs.find((p) => p.answers) ?? pairs.find((p) => p.same)
  const service = pair?.service ?? sorted.find((s) => s.lever === lever)
  if (!service) return null
  const demo = exampleOf(service)?.demo?.(business)
  return {
    business,
    service: service.name,
    before: pair ? { quote: pair.problem.quote, source: pair.problem.source } : null,
    after: demo ? { serviceId: service.id, service: service.name, ...demo } : { kind: 'words', does: withoutAmounts(service.does ?? '') },
  }
}
