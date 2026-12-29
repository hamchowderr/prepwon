import type { PageBlocks } from './page-blocks.ts'
import { matchPlaybook, PLAYBOOK_TEMPLATES } from './library.ts'

/** What a business in an industry got from work like ours. Every word is typed or published, never written by a model. */
type Work = { business: string; /** What was automated. */ did: string; result: string }

/** Work somebody else did, as they published it. It is never shown without `publisher` and `url`. */
type CaseStudy = Work & { publisher: string; url: string }

/** Work the agency did itself, by playbook id. */
export type PastWork = Work & { playbook: string; url: string | null; /** The won deal whose results this is, when it was not typed in Settings. */ from?: string }

/** One example to show. `publisher` is null only for the agency's own work. */
export type Example = Work & { own: boolean; publisher: string | null; url: string | null }

const RILEY: CaseStudy = { business: 'Riley Plumbing Heating & Air', did: 'An AI voice agent answers the calls the office cannot pick up and books the job.', result: 'Calls that get booked went from under 50% to 80%', publisher: 'ServiceTitan', url: 'https://www.servicetitan.com/case-studies/riley-virtual-agents' }
const LEVINSON: CaseStudy = { business: 'Levinson & Stefani Injury Lawyers', did: 'Agreements, follow-ups and onboarding for new cases go out by themselves.', result: '75% less manual intake work', publisher: 'Lawmatics', url: 'https://www.lawmatics.com/case-study/levinson-and-stefani' }

/** By playbook id. Each was read on its page on 28 December 2026. An industry with only a weak one has none. */
export const CASE_STUDIES: Record<string, CaseStudy> = {
  dental: { business: 'Citrus Heights Dental', did: 'Recall messages and appointment confirmations go out by themselves.', result: '10 times more recall appointments and 55% fewer no-shows', publisher: 'Solutionreach', url: 'https://www.solutionreach.com/case-study/dental-practice-schedules-10x-more-recall-appointments' },
  hvac: { business: 'Arctic Air', did: 'An AI voice agent answers calls and schedules service, after hours too.', result: 'Revenue up 30%', publisher: 'Podium', url: 'https://www.podium.com/case-study/arctic-air' },
  plumbing: RILEY,
  contractor: RILEY,
  law: LEVINSON,
  injury: LEVINSON,
  medspa: { business: 'VIO Med Spa, 28 locations', did: 'Texts get an automatic reply outside business hours, and common answers are saved.', result: '35% fewer no-shows and 45+ hours saved a month', publisher: 'Zenoti', url: 'https://www.zenoti.com/resources/vio-med-spa' },
  roofing: { business: 'Summit Roofing', did: 'Roof measurements arrive before the visit and fill in the estimate.', result: 'Estimates in 10 to 15 minutes instead of days', publisher: 'ServiceTitan', url: 'https://www.servicetitan.com/blog/success-story-summit-roofing-first-visit-close-rate' },
  property: { business: 'Sun Property Group, 200+ units', did: 'An assistant replies to renters, screens them and schedules tours.', result: '70+ hours saved in one month', publisher: 'ApartmentAdvisor', url: 'https://partners.apartmentadvisor.com/case-studies/sun-property-group' },
  moving: { business: 'My Guys Moving & Storage', did: 'Estimates, booking and storage billing moved from paper into one system.', result: '60% less time to book a job and 10 hours saved a week', publisher: 'SmartMoving', url: 'https://www.smartmoving.com/case-studies/how-switching-software-helped-my-guys-moving-storage-streamline-operation' },
  gym: { business: 'Gold’s Gym Idaho, three clubs', did: 'An AI agent answers calls, qualifies leads and books tours.', result: '410 qualified leads from 4,127 conversations in three months', publisher: 'ABC Fitness', url: 'https://abcfitness.com/abc-articles/410-qualified-leads-in-one-quarter-how-golds-gym-idaho-uses-an-ai-sales-agent-to-save-every-missed-call/' },
  detailing: { business: 'New England Auto Spa', did: 'Customers book online and get automatic reminders.', result: '99% of customers show up, and 40% book online', publisher: 'Yocale', url: 'https://www.yocale.com/case-studies/newengland-autospa-case-study' },
  trucking: { business: 'Polyak Trucking', did: 'AI read the vehicle tracking data and found hours paid for idle time in the yard.', result: '$53,000 in labor costs recovered', publisher: 'FreightWaves', url: 'https://www.freightwaves.com/news/ai-saves-trucking-company-53000-annually' },
  cleaning: { business: 'Neatfreak Cleaning', did: 'Schedules and payments moved from paper to an app the crews check.', result: 'About 3 hours of office work saved a day', publisher: 'Jobber', url: 'https://www.getjobber.com/academy/cleaning/neatfreak-cleaning/' },
  clinic: { business: 'GPW Health Center', did: 'Patients get automatic reminders and change their visit from the text.', result: 'No-shows fell from 32% to 22%', publisher: 'Luma Health', url: 'https://www.lumahealth.io/hubfs/Luma-Health-2026/Resources/GPW-Health-Center-Luma-Case-Study.pdf' },
  online: { business: 'Obvi, an online store', did: 'AI answers the simple support questions.', result: '150+ support tickets a day with 1.5 people', publisher: 'Gorgias', url: 'https://www.gorgias.com/customers/obvi' },
}

/** The one example to show a business in this industry: the agency's own newest work in it, else the published one, else none. */
export function exampleFor(industry: string | null, own: PastWork[]): Example | null {
  const id = matchPlaybook(industry, PLAYBOOK_TEMPLATES)?.id
  if (!id) return null
  const mine = own.find((w) => w.playbook === id)
  if (mine) return { business: mine.business, did: mine.did, result: mine.result, url: mine.url, publisher: null, own: true }
  const published = CASE_STUDIES[id]
  return published ? { ...published, own: false } : null
}

/** Where an example comes from, for the rep. */
export const exampleSource = (e: Example) => (e.own ? 'Your past work, from Settings' : `Published by ${e.publisher}. This is someone else’s work, and the page says so.`)

/** The page's parts with this example, or with none. */
export function withProof(blocks: PageBlocks, example: Example | null): PageBlocks {
  const { proof: _old, ...rest } = blocks
  return example ? { ...rest, proof: { ...example, source: `${example.business}: ${example.result}. ${exampleSource(example)}` } } : rest
}
