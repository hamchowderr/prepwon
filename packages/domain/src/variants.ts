/**
 * The different businesses one industry's playbook covers. A repair and a new
 * system are both HVAC, but their prices and close rates have nothing in common,
 * so each has its own usual numbers. Browser-safe.
 */
import { LEVERS, type Lever, type UsualValues } from './levers.ts'

/** What a business keeps after every cost, overhead included, and the page that says so. */
export type NetProfit = { value: number; source: string }

/** One kind of business inside an industry. A null number is one nobody publishes: it is asked on the call, never guessed. */
export type PlaybookVariant = {
  id: string
  name: string
  /** Words that point to this kind of work, in the industry's name or on the site. Short ones are there so "residential and commercial roofing" names both. */
  match: string[]
  values: UsualValues
  /**
   * The page each number comes from. `tx` has none when it only says how the sale
   * is counted: 1 for a one-off job, 12 for a monthly bill, 52 for a weekly one.
   */
  sources: Record<Lever, string | null> & { stay?: string }
  /** For context only: the formula never reads it. */
  net?: NetProfit
  /**
   * A business of its own, such as a vet beside medical clinics. It is picked only
   * when the industry names it, and never offered as part of another's mix.
   */
  namedOnly?: boolean
  /** Words that rule it out: a remodeler who also paints is a remodeler. */
  unless?: string[]
}

type Published = Partial<Record<Lever | 'stay', [value: number, source: string]>>

/** A variant from the numbers that are published; every other one is null. `tx` may be a bare count (see `sources`). */
function variant(id: string, name: string, match: string[], { tx, net, ...published }: Omit<Published, 'tx'> & { tx?: 1 | 12 | 52 | [number, string]; net?: [value: number, source: string] } = {}): PlaybookVariant {
  const all: Published = { ...published, ...(Array.isArray(tx) && { tx }) }
  const pick = <T>(f: (l: Lever) => T) => Object.fromEntries(LEVERS.map((l) => [l, f(l)])) as Record<Lever, T>
  return {
    id,
    name,
    match,
    values: { ...pick((l) => all[l]?.[0] ?? null), ...(typeof tx === 'number' && { tx }), ...(all.stay && { stay: all.stay[0] }) },
    sources: { ...pick((l) => all[l]?.[1] ?? null), ...(all.stay && { stay: all.stay[1] }) },
    ...(net && { net: { value: net[0], source: net[1] } }),
  }
}

/** A business of its own inside an industry (see `namedOnly`), with no published numbers. */
const named = (id: string, name: string, match: string[], unless?: string[]): PlaybookVariant => ({ ...variant(id, name, match), namedOnly: true, ...(unless && { unless }) })

const HVAC_SURVEY = 'https://www.achrnews.com/articles/165799-survey-reveals-strategies-to-boost-hvac-close-rates-by-double-digits'
const OWNER_OPERATORS = 'https://www.ooida.com/wp-content/uploads/2022/05/2022-Owner-Operator-Survey.pdf'
const MOVING_COSTS = 'https://www.thisoldhouse.com/moving/moving-costs'
const CLINIC_LEADS = 'https://www.liine.com/wp-content/uploads/dlm_uploads/2024/02/Specialty-Healthcare-Marketing-Benchmark-Report-Q1-2024.pdf'
const ROOFING_MARGIN = 'https://www.jobnimbus.com/blog/roofing-business-profit-margin'
const SALON_TICKETS = 'https://www.zenoti.com/thecheckin/no-show-revenue-calculator'
const ABM_FILING = 'https://www.sec.gov/Archives/edgar/data/771497/000077149725000031/abm-20251031.htm'
const STORE_SURVEY = 'https://www.ecommercefuel.com/ecommerce-trends/'
const GYM_DATA = 'https://www.buzzsprout.com/46217/episodes/18263477-use-this-data-to-grow-your-gym-in-2026-sales-and-marketing-deep-dive'

/**
 * Variants by playbook id. Margins are gross only; a figure published as net
 * profit goes in `net`. A rate published as appointments booked is used as is.
 */
export const PLAYBOOK_VARIANTS: Record<string, PlaybookVariant[]> = {
  hvac: [
    variant('service', 'Repair And Service', ['repair', 'tune up', 'maintenance plan', 'duct cleaning'], {
      conv: [0.38, 'https://www.servicetitan.com/blog/data-call-booking-rates'],
      sale: [390, HVAC_SURVEY],
      margin: [0.55, 'https://www.servicetitan.com/blog/hvac-profit-margins'],
    }),
    variant('install', 'New System Installs', ['install', 'replacement', 'new system'], {
      conv: [0.45, HVAC_SURVEY],
      tx: 1,
      sale: [16500, 'https://pearlscore.com/news/average-hvac-replacement-cost'],
    }),
  ],
  trucking: [
    variant('leased', 'Leased-On Owner-Operator', ['leased on', 'leased to', 'lease operator'], { sale: [1200, OWNER_OPERATORS] }),
    variant('authority', 'Own-Authority Operator', ['own authority', 'independent owner operator', 'single truck', 'one truck'], { sale: [1200, OWNER_OPERATORS] }),
    variant('fleet', 'Small Fleet', ['our fleet', 'fleet of', 'our drivers', 'hiring drivers', 'driver jobs', 'join our team', 'drive for us', 'company drivers']),
  ],
  roadside: [
    variant('cash', 'Private Cash Calls', ['no membership', 'cash call', 'private tow', 'pay on arrival'], { tx: 1 }),
    variant('club', 'Motor Club Work', ['motor club', 'aaa approved', 'aaa contractor', 'aaa service provider']),
    variant('police', 'Police Tows', ['police tow', 'police rotation', 'law enforcement', 'impound', 'non consent tow'], {
      tx: 1,
      sale: [174, 'https://pwehelp.houstontx.gov/council/committees/rna/20211214/Non-Consent-Tow.pdf'],
    }),
    variant('accounts', 'Business Accounts', ['fleet account', 'commercial account', 'fleet tow', 'dealership', 'body shop', 'fleet service']),
  ],
  detailing: [
    variant('mobile', 'Mobile Detailing', ['mobile', 'we come to you', 'full detail', 'interior detail', 'exterior detail', 'hand wash'], {
      sale: [176, 'https://www.housecallpro.com/resources/how-much-to-charge-for-car-detailing/'],
    }),
    variant('coating', 'Coating And Film', ['ceramic coating', 'graphene coating', 'paint protection film', 'ppf', 'paint correction', 'window tint', 'vinyl wrap', 'clear bra'], {
      tx: 1,
      sale: [2100, 'https://www.thepricer.org/how-much-does-paint-protection-film-ppf-cost/'],
    }),
  ],
  cleaning: [
    variant('home', 'Home Cleaning', ['house clean', 'home clean', 'residential', 'maid', 'housekeep', 'apartment clean', 'move out clean'], {
      sale: [175, 'https://www.franchisechatter.com/2025/11/15/molly-maid-franchise-review-2025-costs-fees-news-average-revenues-and-or-profits/'],
    }),
    variant('commercial', 'Commercial Cleaning', ['commercial', 'janitorial', 'office clean', 'facility clean', 'medical office', 'building maintenance'], {
      tx: 12,
      sale: [1525, 'https://www.getjobber.com/academy/cleaning/is-a-cleaning-business-profitable/'],
      margin: [0.123, ABM_FILING],
      net: [0.019, ABM_FILING],
    }),
  ],
  online: [
    variant('agency', 'Agency Or Consultant', ['agency', 'consultant', 'consulting', 'consultancy', 'web design', 'digital marketing', 'seo service', 'done for you'], {
      tx: 12,
      sale: [750, 'https://seranking.com/blog/seo-pricing/'],
      net: [0.13, 'https://bsscommerce.com/services/blog/average-profit-margin-for-marketing-agency/'],
    }),
    variant('course', 'Course Or Coaching', ['online course', 'courses', 'coach', 'mentorship', 'masterclass', 'webinar', 'cohort']),
    // Stores publish a rate per visit, not per enquiry, so conversion stays null.
    variant('store', 'Online Store', ['online store', 'online retailer', 'ecommerce store', 'e commerce store', 'shopify store', 'add to cart', 'free shipping', 'shop now'], {
      sale: [111, 'https://chargebacks911.com/shopify-statistics/'],
      margin: [0.495, STORE_SURVEY],
      net: [0.106, STORE_SURVEY],
    }),
    named('software', 'Software Company', ['saas', 'software company', 'software as a service', 'software developer', 'software development', 'app developer']),
  ],
  restaurant: [
    variant('meals', 'Restaurant Meals', ['restaurant', 'reservation', 'order online', 'happy hour', 'dinner menu', 'lunch menu', 'dine in', 'takeout', 'brunch', 'cafe', 'coffee shop', 'bakery', 'bistro', 'pizzeria'], {
      net: [0.028, 'https://restaurant.org/research-and-media/media/press-releases/new-resource-from-national-restaurant-association-provides-insights-into-operational-realities/'],
    }),
    variant('events', 'Catering And Events', ['catering', 'caterer', 'private event', 'private dining', 'wedding', 'corporate event', 'banquet'], {
      sale: [3000, 'https://tripleseat.com/blog/a-look-back-at-2024-in-events-celebrating-tripleseat-customers-generating-billions-in-event-revenue/'],
    }),
    named('hotel', 'Hotel', ['hotel', 'motel', 'bed and breakfast', 'guest house']),
  ],
  moving: [
    variant('local', 'Local Moves', ['local', 'apartment mov', 'same day mov', 'in town mov'], {
      conv: [0.39, 'https://www.smartmoving.com/blog/2026-moving-company-sales-benchmarks'],
      tx: 1,
      sale: [1489, MOVING_COSTS],
    }),
    variant('long', 'Long-Distance Moves', ['long distance', 'cross country', 'interstate', 'out of state', 'van line'], { tx: 1, sale: [3129, MOVING_COSTS] }),
  ],
  clinic: [
    variant('insurance', 'Insurance Clinic', ['insurance accepted', 'accepted insurance', 'insurance plans', 'we accept insurance', 'accept most insurance', 'in network', 'medicare', 'medicaid', 'copay'], { conv: [0.54, CLINIC_LEADS] }),
    variant('dpc', 'Direct Primary Care', ['direct primary care', 'dpc', 'concierge medicine', 'membership medicine', 'monthly membership'], {
      tx: 12,
      sale: [99, 'https://www.elationhealth.com/resources/blogs/the-state-of-dpc-what-a-new-report-reveals-about-its-growth-and-sustainability'],
    }),
    variant('specialty', 'Specialty Clinic', ['dermatolog', 'orthopedic', 'cardiolog', 'gastroenterolog', 'urolog', 'ophthalmolog', 'endocrinolog', 'hormone therapy', 'functional medicine', 'specialty clinic'], { conv: [0.54, CLINIC_LEADS] }),
    named('chiro', 'Chiropractor', ['chiropract']),
    named('vet', 'Veterinary Clinic', ['veterinar', 'animal hospital', 'vet clinic']),
  ],
  contractor: [
    named('trade', 'Trade Contractor', ['electrician', 'electrical', 'landscap', 'lawn care', 'flooring', 'painter', 'painting', 'handyman', 'fencing', 'fence', 'concrete', 'drywall', 'carpent', 'masonry', 'tiling', 'pool builder', 'tree service', 'window installation', 'garage door', 'paving'], ['remodel', 'renovation', 'general contractor', 'design build', 'home addition']),
  ],
  roofing: [
    // Homes are both insurance and retail work, so "residential" alone does not tell them apart.
    variant('insurance', 'Insurance Claims', ['insurance claim', 'storm damage', 'hail damage', 'wind damage', 'storm restoration', 'insurance restoration', 'residential'], {
      tx: 1,
      sale: [17600, 'https://s29.q4cdn.com/767340216/files/doc_news/Roofing-Reality-Check-Risk-Is-Rising-Even-in-Quiet-Storm-Years-2026.pdf'],
      margin: [0.3, ROOFING_MARGIN],
    }),
    variant('retail', 'Retail Replacement', ['roof replacement', 'residential', 'new roof', 'roof financing', 'shingle roof'], { tx: 1, sale: [10000, 'https://www.fixr.com/costs/roof-replacement'], margin: [0.3, ROOFING_MARGIN] }),
    variant('commercial', 'Commercial Roofing', ['commercial roof', 'flat roof', 'tpo', 'epdm', 'industrial roof', 'roof coating', 'low slope']),
  ],
  law: [
    variant('estate', 'Estate Planning', ['estate plan', 'probate', 'wills', 'living trust', 'trust administration', 'elder law'], { tx: 1 }),
    variant('family', 'Family Law', ['family law', 'divorce', 'child custody', 'child support', 'alimony'], { tx: 1, sale: [7000, 'https://www.fool.com/money/research/average-cost-of-divorce/'] }),
    variant('criminal', 'Criminal Defense', ['criminal defense', 'criminal law', 'dui', 'dwi', 'felony', 'misdemeanor'], { tx: 1 }),
  ],
  salon: [
    variant('hair', 'Hair Salon', ['hair', 'balayage', 'blowout', 'salon and'], { sale: [77, SALON_TICKETS] }),
    variant('barber', 'Barbershop', ['barber', 'fades', 'beard trim', 'hot towel shave'], { tx: [7, 'https://getsquire.com/barbershop-trends-insights-report'], sale: [34, SALON_TICKETS] }),
    variant('nails', 'Nail Salon', ['nail', 'manicure', 'pedicure', 'gel nails', 'acrylic nails'], { sale: [73, SALON_TICKETS] }),
    variant('spa', 'Day Spa', ['day spa', 'and spa', 'massage', 'facial', 'body wrap', 'sauna'], {
      sale: [110, 'https://www.healthclubmanagement.co.uk/health-club-management-news/ISPA-releases-full-2026-US-Spa-Industry-Study-as-annual-industry-revenue-rises-by-US1bn/363289'],
    }),
    variant('rental', 'Chair Rental', ['chair rental', 'booth rental', 'booth rent', 'rent a chair', 'salon suite', 'suites for rent'], { tx: 52, sale: [225, 'https://www.vagaro.com/learn/salon-booth-rental-pricing-cost-guide'] }),
  ],
  gym: [
    variant('coached', 'Coached Gym', ['crossfit', 'personal training', 'semi private', 'small group training', 'group class', 'strength coach', 'coaches', 'bootcamp', 'pilates', 'yoga', 'martial arts', 'personal trainer'], {
      leads: [240, GYM_DATA],
      tx: 12,
      sale: [159, GYM_DATA],
      stay: [0.507, 'https://www.crossfit.com/wp-content/uploads/2026/07/29170359/Ben-The-3-Shift-CFOCC2026.pdf'],
    }),
    variant('lowprice', 'Low-Price Gym', ['24 hour gym', '24 7 gym', '24 hour access', '24 7 access', 'no commitment', 'low price', 'a month no contract', 'tanning'], {
      tx: 12,
      sale: [19.51, 'https://www.sec.gov/Archives/edgar/data/1637207/000163720726000011/plnt-20251231.htm'],
    }),
  ],
}

const words = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `

/** How often a variant's words appear, each at a word start; a longer phrase counts once, not also as the shorter one inside it. */
function mentions(text: string, v: PlaybookVariant): number {
  if (v.unless?.some((u) => text.includes(` ${words(u).trim()}`))) return 0
  const terms = v.match.map((m) => words(m).trim()).sort((a, b) => b.length - a.length)
  return terms.length ? (text.match(new RegExp(` (?:${terms.join('|')})`, 'g')) ?? []).length : 0
}

/** How many times more often than any other a variant must appear on a site to be the one. */
const CLEAR_LEAD = 3

/**
 * The kind of business this is, or null when it is not clear. The researched
 * industry decides when it names any variant: one is the answer, two is a mix.
 * Otherwise the site's own words decide, when one variant clearly leads.
 */
export function pickVariant(variants: PlaybookVariant[], industry: string | null, siteText: string): PlaybookVariant | null {
  const named = variants.filter((v) => mentions(words(industry ?? ''), v) > 0)
  if (named.length) return named.length === 1 ? named[0]! : null
  const text = words(siteText)
  const [first, second] = variants.filter((v) => !v.namedOnly).map((v) => ({ v, n: mentions(text, v) })).sort((a, b) => b.n - a.n)
  return first && first.n > 0 && first.n >= CLEAR_LEAD * (second?.n ?? 0) ? first.v : null
}

/** The question that finds the mix, as a rep would say it. Null when there is nothing to split. */
export function mixQuestion(variants: PlaybookVariant[]): string | null {
  const parts = variants.filter((v) => !v.namedOnly)
  if (parts.length < 2) return null
  const names = parts.map((v) => v.name.toLowerCase())
  return `How does your work split between ${names.slice(0, -1).join(', ')} and ${names.at(-1)}?`
}
