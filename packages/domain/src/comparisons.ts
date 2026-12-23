/**
 * Published numbers an owner can hold their own beside: what is usual, and what
 * the best tenth reach where the page says so. Each was read on its source page.
 * An industry with none gets no comparison. Browser-safe.
 */
import type { FixStage, Lever } from './levers.ts'

export type Comparison = {
  /** Unique within its industry. */
  id: string
  /** What is measured, as a heading. */
  name: string
  /** The part of the profit formula it belongs to. */
  stage: Lever | FixStage
  /** What to listen for on the call, as a share from 0 to 1. */
  hear: string
  ask: string
  usual: number
  /** What the best tenth reach. Null when the page does not say. */
  top: number | null
  better: 'higher' | 'lower'
  /** Who was measured, and the year of the data or, when that is not given, of the page. */
  who: string
  year: number
  source: string
  /** The variants it applies to, by id. Left out when it applies to all of them. */
  kinds?: string[]
}

const DENTAL_KPIS = 'https://henryscheinone.com/insights/blogs/dental-practice-performance-checklist-2026'
const TRADE_CALLS = 'https://www.servicetitan.com/blog/data-call-booking-rates'
const CLINIC_LEADS = 'https://www.liine.com/wp-content/uploads/dlm_uploads/2024/02/Specialty-Healthcare-Marketing-Benchmark-Report-Q1-2024.pdf'
const LAW_LEADS = 'https://mycase.com/wp-content/uploads/2024/09/MyCase-BenchmarkReport-Part2-2024.pdf'
const GYM_STAYING = 'https://www.crossfit.com/wp-content/uploads/2026/07/29170359/Ben-The-3-Shift-CFOCC2026.pdf'

const callsBooked = (usual: number): Comparison => ({
  id: 'calls-booked', name: 'Calls That Become Jobs', stage: 'conv', hear: 'share of incoming calls that get booked as a job',
  ask: 'Of ten people who call, how many get booked?', usual, top: null, better: 'higher', who: 'Trade businesses using one job-management system', year: 2022, source: TRADE_CALLS,
})
const consults = (usual: number, kind?: string): Comparison => ({
  id: kind ? `consults-${kind}` : 'consults', name: 'Enquiries That Reach A Consultation', stage: 'conv', hear: 'share of enquiries that attend a consultation',
  ask: 'Of ten people who contact you, how many make it to a consultation?', usual, top: null, better: 'higher', who: 'Law firms using one case-management system', year: 2023, source: LAW_LEADS, ...(kind && { kinds: [kind] }),
})

/** By playbook id. */
export const COMPARISONS: Record<string, Comparison[]> = {
  dental: [
    { id: 'rebooked', name: 'Leave With The Next Visit Booked', stage: 'stay', hear: 'share of patients who leave with their next visit booked', ask: 'Of ten people who finish a cleaning, how many leave with the next one booked?', usual: 0.76, top: 0.92, better: 'higher', who: 'Dental practices using one practice-management system', year: 2026, source: DENTAL_KPIS },
    { id: 'callers-booked', name: 'New Callers Who Get Booked', stage: 'conv', hear: 'share of new-patient enquiries that become an appointment', ask: 'Of ten new patients who reach out, how many get an appointment?', usual: 0.571, top: null, better: 'higher', who: 'US dental practices, nearly 50,000 new-patient enquiries', year: 2023, source: 'https://www.liine.com/wp-content/uploads/dlm_uploads/2024/02/Dentistry-Marketing-Benchmark-Report-2024.pdf' },
    { id: 'treatment-accepted', name: 'Treatment Plans Accepted', stage: 'conv', hear: 'share of recommended treatment that patients accept', ask: 'When you recommend treatment, how often do they go ahead?', usual: 0.45, top: 0.75, better: 'higher', who: 'Dental practices using one practice-management system', year: 2026, source: DENTAL_KPIS },
  ],
  hvac: [
    callsBooked(0.38),
    { id: 'installs-closed', name: 'Install Quotes That Close', stage: 'conv', hear: 'share of install quotes that become jobs', ask: 'Of ten system quotes, how many turn into jobs?', usual: 0.45, top: null, better: 'higher', who: 'Residential contractors in a trade survey', year: 2026, source: 'https://www.achrnews.com/articles/165799-survey-reveals-strategies-to-boost-hvac-close-rates-by-double-digits', kinds: ['install'] },
  ],
  plumbing: [callsBooked(0.43)],
  pest: [
    { id: 'kept', name: 'Customers Kept Each Year', stage: 'stay', hear: 'share of customers still there a year later', ask: 'Of a hundred customers at the start of a year, how many are still with you at the end?', usual: 0.805, top: null, better: 'higher', who: 'One national pest control company, North America', year: 2025, source: 'https://www.sec.gov/Archives/edgar/data/930157/000110465926034062/rto-20251231xex15d1.htm' },
  ],
  medspa: [
    { id: 'callers-booked', name: 'Enquiries That Get Booked', stage: 'conv', hear: 'share of new enquiries that become an appointment', ask: 'Of ten new people who reach out, how many get an appointment?', usual: 0.426, top: null, better: 'higher', who: 'Aesthetics and cosmetic surgery practices', year: 2023, source: CLINIC_LEADS },
  ],
  pt: [
    { id: 'missed', name: 'Visits Missed', stage: 'tx', hear: 'share of booked visits where the patient does not show up', ask: 'Out of ten booked visits, how many do not show?', usual: 0.104, top: null, better: 'lower', who: '634 US outpatient physical therapists', year: 2015, source: 'https://oasis.library.unlv.edu/thesesdissertations/2323/' },
  ],
  injury: [consults(0.07)],
  law: [consults(0.12, 'family'), consults(0.27, 'estate'), consults(0.08, 'criminal')],
  clinic: [
    { id: 'copays', name: 'Copays Collected At The Visit', stage: 'margin', hear: 'share of copays collected before the patient leaves', ask: 'How many copays do you collect before the patient leaves?', usual: 0.72, top: null, better: 'higher', who: 'US medical practices', year: 2024, source: 'https://www.mgma.com/mgma-stat/days-in-a/r-holds-steady-for-most-practices-but-payer-pressure-persists-in-2026', kinds: ['insurance', 'specialty'] },
  ],
  gym: [
    { id: 'kept-monthly', name: 'Members Kept Each Month', stage: 'stay', hear: 'share of members who stay from one month to the next (1 minus the share who leave in a month)', ask: 'How many members leave in a normal month?', usual: 0.945, top: 0.973, better: 'higher', who: 'CrossFit gyms', year: 2026, source: GYM_STAYING, kinds: ['coached'] },
    { id: 'first-90', name: 'New Members Still There After 90 Days', stage: 'stay', hear: 'share of new members still there after 90 days', ask: 'Of ten people who join, how many are still here three months later?', usual: 0.592, top: 0.719, better: 'higher', who: 'CrossFit gyms', year: 2026, source: GYM_STAYING, kinds: ['coached'] },
  ],
  restaurant: [
    { id: 'labor', name: 'Share Of Sales Spent On Staff', stage: 'margin', hear: 'share of sales that goes to payroll and benefits', ask: 'Out of every hundred dollars in sales, how much goes to staff?', usual: 0.365, top: null, better: 'lower', who: 'US full-service restaurants, the middle one', year: 2025, source: 'https://restaurant.org/research-and-media/media/press-releases/new-resource-from-national-restaurant-association-provides-insights-into-operational-realities/', kinds: ['meals'] },
  ],
  moving: [
    { id: 'leads-booked', name: 'Leads That Become Moves', stage: 'conv', hear: 'share of leads that become a booked move', ask: 'Of ten people who ask for a quote, how many book?', usual: 0.39, top: null, better: 'higher', who: '484 moving companies in the US and Canada', year: 2026, source: 'https://www.smartmoving.com/blog/2026-moving-company-sales-benchmarks' },
  ],
  salon: [
    { id: 'first-return', name: 'First-Time Clients Who Come Back', stage: 'stay', hear: 'share of first-time clients who come back for a second visit', ask: 'Of ten first-time clients, how many come back?', usual: 0.45, top: 0.7, better: 'higher', who: 'Salons using one booking system', year: 2023, source: 'https://www.salontoday.com/1088748/boulevard-report-reveals-top-performing-salons-retain-56-more-first-time-visitor', kinds: ['hair', 'barber', 'nails', 'spa'] },
  ],
  contractor: [
    { id: 'kept-of-job', name: 'Kept From Each Job Before Overhead', stage: 'margin', hear: 'share of a job left after its labor, materials and subcontractors', ask: 'After labor, materials and subs, how much of a job is left?', usual: 0.299, top: null, better: 'higher', who: 'US residential remodelers', year: 2024, source: 'https://eyeonhousing.org/2026/04/remodelers-saw-profit-margin-gains-in-2024/' },
  ],
  online: [
    { id: 'buy-again', name: 'Customers Who Buy Again', stage: 'stay', hear: 'share of store customers who place a second order', ask: 'Of ten people who buy, how many ever buy again?', usual: 0.25, top: null, better: 'higher', who: 'Shopify stores', year: 2024, source: 'https://www.littlestreamsoftware.com/articles/2024-data-study', kinds: ['store'] },
  ],
}

/**
 * What can be compared for a business, by its playbook and its kind. One that
 * only fits another kind is left out, and so is one that only fits some kinds
 * while this business's is not known.
 */
export function comparisonsFor(playbookId: string, kind: string | null): Comparison[] {
  return (COMPARISONS[playbookId] ?? []).filter((c) => !c.kinds || (kind !== null && c.kinds.includes(kind)))
}

export type Standing = 'behind' | 'usual' | 'ahead'

/** Where their number stands beside the usual one. Within three points is the same: the two were never measured alike. */
export function standing(theirs: number, c: Pick<Comparison, 'usual' | 'better'>): Standing {
  const diff = (theirs - c.usual) * (c.better === 'higher' ? 1 : -1)
  return Math.abs(diff) < 0.03 - 1e-9 ? 'usual' : diff > 0 ? 'ahead' : 'behind'
}
