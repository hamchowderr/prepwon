import type { FixStage } from './fix-rank.ts'
import type { Lever, PlaybookValues } from './levers.ts'
import { type NetProfit, PLAYBOOK_VARIANTS, type PlaybookVariant } from './variants.ts'

/**
 * The shared library an organisation starts from: usual numbers for the
 * industries its prospects work in, and the kinds of fix it may sell. An org
 * copies a template into its own database and sets its own numbers and prices.
 * Nothing here is a price: services have none until the org sets one.
 * Browser-safe.
 */

/** Usual numbers for one industry. A null source means the number is an estimate to replace on the call. */
export type PlaybookTemplate = {
  id: string
  name: string
  /** Words in a business's industry or pages that point to this industry. */
  match: string[]
  /** Review and listing sites where businesses in this industry have profiles. */
  directories: string[]
  /** Leads a year, share that become customers, purchases per customer a year, average sale, share kept from each sale before overhead (null when no page publishes it); and the share of customers who stay each year, only where one is published. */
  values: PlaybookValues
  sources: Record<Lever, string | null> & { stay?: string }
  /** What the whole business keeps after every cost, where one is published. For context only: the formula never reads it. */
  net?: NetProfit
  /** The different businesses this industry covers, each with its own numbers. The values above are for when it is not clear which one a business is. */
  variants?: PlaybookVariant[]
}

const INDUSTRIES: PlaybookTemplate[] = [
  { id: "roofing", name: "Roofing", match: ["roof", "shingle", "re-roof"], directories: ["angi.com", "homeadvisor.com", "yelp.com"], values: {leads: 1080, conv: 0.228, tx: 1, sale: 16500, margin: 0.3}, sources: {"leads": null, "conv": null, "tx": null, "sale": null, "margin": "https://www.jobnimbus.com/blog/roofing-business-profit-margin"} },
  { id: "hvac", name: "HVAC", match: ["hvac", "heating and cooling", "heating and air", "air conditioning", "furnace repair", "ac repair", "heat pump", "ductless mini-split", "boiler", "duct cleaning", "indoor air quality", "trane", "lennox", "carrier hvac", "carrier air conditioner", "carrier dealer"], directories: ["angi.com", "homeadvisor.com", "yelp.com"], values: {leads: 2400, conv: 0.26, tx: 1.4, sale: 390, margin: 0.5}, sources: {"leads": null, "conv": null, "tx": null, "sale": "https://www.achrnews.com/articles/165799-survey-reveals-strategies-to-boost-hvac-close-rates-by-double-digits", "margin": "https://www.servicetitan.com/blog/hvac-profit-margins"}, net: { value: 0.06, source: "https://contractingbusiness.com/industry-news/news/55336587/hvac-study-reveals-key-drivers-of-contractor-profitability-and-growth" } },
  { id: "plumbing", name: "Plumbing", match: ["plumber", "plumbing", "drain cleaning", "clogged drain", "water heater", "tankless", "sewer repair", "leak detection", "repipe", "toilet repair", "faucet", "garbage disposal", "sump pump", "hydro jetting", "rooter"], directories: ["angi.com", "homeadvisor.com", "yelp.com"], values: {leads: 2160, conv: 0.3225, tx: 1.15, sale: 325, margin: 0.45}, sources: {"leads": null, "conv": null, "tx": null, "sale": "https://www.thisoldhouse.com/plumbing/plumbing-cost", "margin": "https://lightningpathpartners.com/blog/plumbing-company-profit-margins"} },
  { id: "pest", name: "Pest Control", match: ["pest control", "exterminator", "termite", "bed bug", "mosquito control", "rodent control", "ant control", "roach", "wildlife removal", "quarterly pest", "sentricon", "wasp", "spider control", "pest management"], directories: ["angi.com", "homeadvisor.com", "yelp.com"], values: {leads: 1440, conv: 0.3705, tx: 3, sale: 171, margin: 0.58, stay: 0.805}, sources: {"stay": "https://www.sec.gov/Archives/edgar/data/930157/000110465926034062/rto-20251231xex15d1.htm", "leads": null, "conv": null, "tx": null, "sale": "https://www.thisoldhouse.com/pest-control/pest-control-cost", "margin": "https://www.npmapestworld.org/your-business/latest-news/npma-and-pco-bookkeepers-release-comprehensive-2025-pest-control-industry-cost-study/"} },
  { id: "medspa", name: "Med Spa", match: ["med spa", "medspa", "medical spa", "medical aesthetics", "aesthetics", "injectables", "injector", "botox", "dysport", "filler", "laser hair removal", "microneedling", "hydrafacial", "body contouring"], directories: ["realself.com", "yelp.com"], values: {leads: 1200, conv: 0.325, tx: 2, sale: 527, margin: 0.5}, sources: {"leads": null, "conv": null, "tx": null, "sale": "https://www.americanmedspa.org/news/2024-medical-spa-state-of-the-industry-executive-report-recap/", "margin": "https://www.buzzsprout.com/1056367/19315292/transcript"} },
  { id: "dental", name: "Dental Practice", match: ["dentist", "dental", "dentistry", "dental implants", "all-on-4", "invisalign", "clear aligners", "veneers", "crowns", "root canal", "teeth whitening", "teeth cleaning", "dentures", "dds", "dmd", "orthodont", "endodont", "periodont", "oral surgeon", "oral surgery"], directories: ["healthgrades.com", "zocdoc.com", "yelp.com"], values: {leads: 720, conv: 0.55, tx: 1, sale: 1000, margin: 0.74}, sources: {"leads": null, "conv": "https://www.liine.com/wp-content/uploads/dlm_uploads/2024/02/Dentistry-Marketing-Benchmark-Report-2024.pdf", "tx": null, "sale": "https://www.dentaleconomics.com/practice/article/55385634/the-economics-of-missed-calls-quantifying-revenue-loss-in-dental-practices", "margin": "https://www.pkfod.com/wp-content/uploads/2025/11/PKFOD-2025-Dental-Book-Final.pdf"} },
  { id: "pt", name: "Physical Therapy", match: ["physical therapy", "physical therapist", "physiotherapy", "sports rehab", "dry needling", "manual therapy", "pelvic floor therapy", "vestibular therapy", "post-surgical rehab", "dpt"], directories: ["healthgrades.com", "zocdoc.com", "yelp.com"], values: {leads: 720, conv: 0.5015, tx: 1.1, sale: 1350, margin: 0.2}, sources: {"leads": null, "conv": null, "tx": null, "sale": "https://www.sec.gov/Archives/edgar/data/0000885978/000088597826000075/f2026q3earningsreleasefinal.htm", "margin": "https://www.sec.gov/Archives/edgar/data/0000885978/000088597826000075/f2026q3earningsreleasefinal.htm"} },
  { id: "injury", name: "Personal Injury Law", match: ["personal injury", "injury lawyer", "injury attorney", "car accident lawyer", "accident attorney", "truck accident", "wrongful death", "no fee unless we win", "free case review", "free case evaluation", "contingency fee", "slip and fall"], directories: ["avvo.com", "justia.com", "martindale.com"], values: {leads: 720, conv: 0.1, tx: 1, sale: 9700, margin: null}, sources: {"leads": null, "conv": null, "tx": null, "sale": "https://www.moneygeek.com/insurance/auto/auto-claims-down-injury-costs-rising/", "margin": null} },
  { id: "mortgage", name: "Mortgage Broker", match: ["mortgage broker", "home loan", "NMLS", "refinance", "pre-approval", "loan officer", "FHA loan", "VA loan", "jumbo loan", "cash-out refinance", "mortgage calculator"], directories: ["zillow.com", "yelp.com"], values: {leads: 480, conv: 0.0875, tx: 0.1, sale: 5580, margin: 0.5}, sources: {"leads": null, "conv": null, "tx": null, "sale": "https://christopholivierconsulting.com/?p=23461", "margin": "https://christopholivierconsulting.com/?p=23461"} },
  { id: "realestate", name: "Real Estate Agent", match: ["realtor", "real estate team", "homes for sale", "home valuation", "what is my home worth", "listing agent", "buyer agent", "sell your home", "featured listings", "real estate brokerage", "real estate agent", "real estate broker"], directories: ["zillow.com", "realtor.com"], values: {leads: 720, conv: 0.042, tx: 0.08, sale: 10000, margin: null}, sources: {"leads": null, "conv": null, "tx": "https://www.nar.realtor/news/economists-outlook/top-10-takeaways-from-nars-2026-profile-of-home-buyers-and-sellers", "sale": "https://listwithclever.com/average-real-estate-commission-rate/", "margin": null} },
  { id: "clinic", name: "Medical Clinic", match: ["functional medicine", "primary care", "concierge medicine", "direct primary care", "hormone therapy", "medical clinic", "integrative medicine", "medical practice"], directories: ["healthgrades.com", "zocdoc.com", "yelp.com"], values: {leads: 480, conv: 0.3, tx: 1.5, sale: 500, margin: null}, sources: {"leads": null, "conv": null, "tx": null, "sale": null, "margin": null} },
  { id: "gym", name: "Gym", match: ["gym", "fitness studio", "personal training", "crossfit", "strength and conditioning", "semi-private training", "class schedule", "gym membership", "yoga", "pilates", "martial arts", "boxing club", "health club", "fitness center", "personal trainer"], directories: ["yelp.com", "classpass.com"], values: {leads: 240, conv: 0.21, tx: 11, sale: 175, margin: null, stay: 0.507}, sources: {"stay": "https://www.crossfit.com/wp-content/uploads/2026/07/29170359/Ben-The-3-Shift-CFOCC2026.pdf", "leads": "https://www.buzzsprout.com/46217/episodes/18263477-use-this-data-to-grow-your-gym-in-2026-sales-and-marketing-deep-dive", "conv": null, "tx": null, "sale": "https://www.buzzsprout.com/46217/episodes/18263477-use-this-data-to-grow-your-gym-in-2026-sales-and-marketing-deep-dive", "margin": null} },
  { id: "restaurant", name: "Restaurant", match: ["restaurant", "reservations", "catering", "private dining", "private events", "order online", "happy hour", "chef", "dinner menu", "lunch menu", "cafe", "coffee shop", "bakery", "bistro", "pizzeria", "caterer", "food truck", "brewery", "sports bar", "cocktail bar"], directories: ["yelp.com", "tripadvisor.com", "opentable.com"], values: {leads: 240, conv: 0.18, tx: 1.3, sale: 2000, margin: null}, sources: {"leads": null, "conv": null, "tx": null, "sale": null, "margin": null} },
  { id: "property", name: "Property Management", match: ["property management", "property manager", "rental management", "tenant screening", "hoa management", "leasing services"], directories: ["yelp.com", "apartments.com"], values: {leads: 240, conv: 0.2, tx: 12, sale: 150, margin: null}, sources: {"leads": null, "conv": null, "tx": null, "sale": null, "margin": null}, net: { value: 0.11, source: "https://www.appfolio.com/blog/drive-profitability-6-key-metrics" } },
  { id: "moving", name: "Moving Company", match: ["moving company", "movers", "local move", "long distance moving", "packing services", "removals", "moving and storage"], directories: ["yelp.com", "angi.com"], values: {leads: 1200, conv: 0.3, tx: 1, sale: 1489, margin: null}, sources: {"leads": null, "conv": null, "tx": null, "sale": "https://www.thisoldhouse.com/moving/moving-costs", "margin": null} },
  { id: "detailing", name: "Car Detailing", match: ["car detailing", "auto detailing", "mobile detailing", "detailing", "ceramic coating", "paint correction", "paint protection film"], directories: ["yelp.com", "angi.com"], values: {leads: 600, conv: 0.4, tx: 2, sale: 176, margin: null}, sources: {"leads": null, "conv": null, "tx": null, "sale": "https://www.housecallpro.com/resources/how-much-to-charge-for-car-detailing/", "margin": null} },
  { id: "trucking", name: "Trucking", match: ["trucking", "freight", "owner operator", "flatbed", "dry van", "less than truckload", "hauling", "dispatch services", "motor carrier", "freight carrier", "intermodal", "drayage"], directories: ["safer.fmcsa.dot.gov", "yelp.com"], values: {leads: 120, conv: 0.2, tx: 20, sale: 2500, margin: null}, sources: {"leads": null, "conv": null, "tx": null, "sale": null, "margin": null} },
  { id: "cleaning", name: "Cleaning Service", match: ["cleaning service", "house cleaning", "maid service", "residential cleaning", "commercial cleaning", "janitorial", "move out cleaning", "deep cleaning"], directories: ["angi.com", "yelp.com", "thumbtack.com"], values: {leads: 720, conv: 0.35, tx: 12, sale: 175, margin: null}, sources: {"leads": null, "conv": null, "tx": null, "sale": "https://www.franchisechatter.com/2025/11/15/molly-maid-franchise-review-2025-costs-fees-news-average-revenues-and-or-profits/", "margin": null} },
  { id: "roadside", name: "Roadside Assistance", match: ["roadside assistance", "towing", "tow truck", "wrecker service", "jump start", "lockout service", "tire change service"], directories: ["yelp.com", "angi.com"], values: {leads: 2400, conv: 0.6, tx: 1, sale: 109, margin: null}, sources: {"leads": null, "conv": null, "tx": null, "sale": null, "margin": null} },
  { id: "salon", name: "Salon", match: ["salon", "hair salon", "nail salon", "barber", "barbershop", "hair stylist", "balayage", "blowout", "day spa", "massage"], directories: ["yelp.com", "vagaro.com", "booksy.com"], values: {leads: 600, conv: 0.5, tx: 6, sale: 60, margin: null}, sources: {"leads": null, "conv": null, "tx": null, "sale": null, "margin": null}, net: { value: 0.07, source: "https://www.salontoday.com/article/28122/www.barberingtoday.com" } },
  { id: "contractor", name: "General Contractor", match: ["general contractor", "remodeling", "home remodel", "kitchen remodel", "bathroom remodel", "home renovation", "design build", "home addition"], directories: ["angi.com", "houzz.com", "homeadvisor.com"], values: {leads: 145, conv: 0.2, tx: 1, sale: 103000, margin: 0.3}, sources: {"leads": "https://www.youtube.com/watch?v=XnfVvAN75go", "conv": null, "tx": null, "sale": "https://www.youtube.com/watch?v=XnfVvAN75go", "margin": "https://eyeonhousing.org/2026/04/remodelers-saw-profit-margin-gains-in-2024/"}, net: { value: 0.063, source: "https://eyeonhousing.org/2026/04/remodelers-saw-profit-margin-gains-in-2024/" } },
  { id: "law", name: "Law Firm", match: ["law firm", "attorney", "lawyer", "legal services", "estate planning", "family law", "criminal defense", "immigration law"], directories: ["avvo.com", "justia.com", "martindale.com"], values: {leads: 480, conv: 0.25, tx: 1, sale: 3500, margin: null}, sources: {"leads": null, "conv": null, "tx": null, "sale": null, "margin": null} },
  { id: "online", name: "Online Service Business", match: ["marketing agency", "digital marketing", "web design", "consultancy", "consulting firm", "online course", "coaching business", "online business", "ecommerce store", "e-commerce store", "shopify store", "online retailer"], directories: ["clutch.co", "trustpilot.com"], values: {leads: 120, conv: 0.2, tx: 12, sale: 3000, margin: null}, sources: {"leads": null, "conv": null, "tx": null, "sale": "https://www.getmonetizely.com/articles/how-much-should-digital-marketing-retainers-cost-a-complete-guide-to-agency-pricing-structures", "margin": null} },
]

export const PLAYBOOK_TEMPLATES: PlaybookTemplate[] = INDUSTRIES.map((p) => (PLAYBOOK_VARIANTS[p.id] ? { ...p, variants: PLAYBOOK_VARIANTS[p.id] } : p))

export const DEMO_KINDS = ['text', 'booking'] as const
export type DemoKind = (typeof DEMO_KINDS)[number]

/** A kind of fix an automation or AI agency builds, tied to the lever it moves. No price: the org sets it. */
export type ServiceTemplate = {
  id: string
  name: string
  lever: Lever
  /** The part of the business it works on, which says what it wins back. */
  stage: FixStage
  /** What the prospect can try on their page: a text conversation or a booking screen. Left out when neither shows it. */
  demo?: DemoKind
  /** What it does for the client, in one sentence. */
  does: string
}

export const SERVICE_TEMPLATES: ServiceTemplate[] = [
  { id: 'speed-to-lead', name: 'Speed to Lead', lever: 'conv', stage: 'reached', demo: 'text', does: 'Replies to every new enquiry within minutes and books the next step.' },
  { id: 'missed-call-text', name: 'Missed-Call Text Back', lever: 'leads', stage: 'reached', demo: 'text', does: 'Texts anyone whose call was missed, with a link to book.' },
  { id: 'voice-agent', name: 'Voice Agent', lever: 'leads', stage: 'reached', does: 'Answers calls after hours and when lines are busy, and books the appointment.' },
  { id: 'online-booking', name: 'Online Booking', lever: 'conv', stage: 'booked', demo: 'booking', does: 'Lets a visitor pick a time without waiting for a call back.' },
  { id: 'quote-follow-up', name: 'Quote Follow-Up', lever: 'conv', stage: 'closed', demo: 'text', does: 'Follows up every open quote until it gets a yes or a no.' },
  { id: 'reactivation', name: 'Past-Customer Reactivation', lever: 'tx', stage: 'database', demo: 'text', does: 'Brings past customers and old leads back with a reason to buy again.' },
  { id: 'rebooking', name: 'Rebooking Reminders', lever: 'tx', stage: 'stay', demo: 'text', does: 'Reminds customers when their next visit or service is due.' },
  { id: 'review-requests', name: 'Review Requests', lever: 'leads', stage: 'enquiries', demo: 'text', does: 'Asks every happy customer for a review at the right moment.' },
  { id: 'tiered-options', name: 'Tiered Options', lever: 'sale', stage: 'sale', does: 'Shows good, better and best choices with every price.' },
  { id: 'crm-reporting', name: 'CRM and Reporting', lever: 'margin', stage: 'margin', does: 'Puts every lead and sale in one place with a weekly report.' },
  { id: 'admin-automation', name: 'Admin Automation', lever: 'margin', stage: 'margin', does: 'Removes typing the same data into several tools.' },
  { id: 'custom-agent', name: 'Custom AI Agent', lever: 'margin', stage: 'margin', does: 'Takes over one repeated task the team does by hand today.' },
]

/** The demo a service names: its template's, or 'any' for the org's own service, whose words say which fits. Null when there is none. */
export function demoFor(templateId: string | null): DemoKind | 'any' | null {
  const t = templateId === null ? null : SERVICE_TEMPLATES.find((x) => x.id === templateId)
  return t ? (t.demo ?? null) : 'any'
}

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ')

/**
 * The playbook among `playbooks` whose name or match words appear in the
 * industry text, preferring the longest match; null when none does. The words
 * of a `namedOnly` variant count only when nothing else matched, so "plumbing
 * and electrical" stays plumbing.
 */
export function matchPlaybook<T extends { name: string; match: string[]; variants?: PlaybookVariant[] }>(industry: string | null, playbooks: T[]): T | null {
  if (!industry) return null
  const text = ` ${words(industry)} `
  return (
    longestMatch(text, playbooks, (p) => [p.name, ...p.match]) ??
    longestMatch(text, playbooks, (p) => (p.variants ?? []).filter((v) => v.namedOnly).flatMap((v) => v.match))
  )
}

function longestMatch<T>(text: string, playbooks: T[], termsOf: (p: T) => string[]): T | null {
  let best: { p: T; len: number } | null = null
  for (const p of playbooks) {
    for (const term of termsOf(p)) {
      const t = words(term).trim()
      if (t && text.includes(` ${t}`) && (!best || t.length > best.len)) best = { p, len: t.length }
    }
  }
  return best?.p ?? null
}
