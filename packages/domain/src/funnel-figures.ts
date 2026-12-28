/**
 * Published funnel figures by playbook id. Each was read on its source page and
 * checked by a person; `npm run funnel-numbers -w @prepwon/research` finds
 * candidates for new ones and never writes here. Browser-safe.
 */
import type { Figure, FigureSource, FunnelNumbers, IndustryFigures, ServiceSale, StageRate } from './funnel-numbers.ts'

const page = (publisher: string, year: number, url: string): FigureSource => ({ url, publisher, year, vendor: false })
/** A page whose publisher sells the fix. */
const vendor = (publisher: string, year: number, url: string): FigureSource => ({ ...page(publisher, year, url), vendor: true })

const figure = (source: FigureSource | FigureSource[], who: string, low: number, high = low): Figure => ({ low, high, who, sources: [source].flat() })
const rate = (from: StageRate['from'], ...f: Parameters<typeof figure>): StageRate => ({ ...figure(...f), from })
const sale = (name: string, source: FigureSource, low: number, high = low, kind?: string, who = 'Prices customers pay in the US'): ServiceSale => ({ name, ...figure(source, who, low, high), ...(kind && { kind }) })

const SEARCH_ADS = vendor('LocaliQ', 2026, 'https://localiq.com/blog/search-advertising-benchmarks/')
const HOME_ADS = vendor('LocaliQ', 2025, 'https://localiq.com/blog/home-services-search-advertising-benchmarks/')
const LOCAL_ADS = vendor('99 Calls', 2026, 'https://99calls.com/blog/lsa-cost-per-lead-by-industry-for-service-contractors')
const TRADE_CALLS = vendor('ServiceTitan', 2022, 'https://www.servicetitan.com/blog/data-call-booking-rates')
const CLINIC_LEADS = vendor('Liine', 2023, 'https://www.liine.com/wp-content/uploads/dlm_uploads/2024/02/Specialty-Healthcare-Marketing-Benchmark-Report-Q1-2024.pdf')
const LAW_LEADS = vendor('MyCase', 2023, 'https://mycase.com/wp-content/uploads/2024/09/MyCase-BenchmarkReport-Part2-2024.pdf')
const LAW_BUDGETS = page('Best Law Firms', 2025, 'https://www.bestlawfirms.com/articles/law-firms-avoiding-marketing-cuts-but-roi-remains-a-problem/7139')
const CENSUS = page('US Census Bureau', 2022, 'https://www2.census.gov/programs-surveys/susb/tables/2022/us_state_naics_detailedsizes_2022.xlsx')
const MAIL = page('Direct Marketing Association, by Chief Marketer', 2012, 'https://www.chiefmarketer.com/direct-mail-gets-most-response-but-email-has-highest-roi-dma/')
const DENTAL_COSTS = vendor('CareCredit', 2025, 'https://www.carecredit.com/dentistry/costs/')
const SALON_TICKETS = vendor('Zenoti', 2026, 'https://www.zenoti.com/thecheckin/no-show-revenue-calculator')
const fixr = (year: number, slug: string) => vendor('Fixr', year, `https://www.fixr.com/costs/${slug}`)

/** Search ads, and Google's pay-per-lead ads where a second page gives those. */
const searchAds = (who: string, cost: number, source = SEARCH_ADS) => figure(source, `Search ads, ${who}`, cost)
const bothAds = (who: string, local: number, search: number) => figure([LOCAL_ADS, HOME_ADS], `Google pay-per-lead ads (low) and search ads (high), ${who}`, local, search)
const perEmployee = (who: string, low: number, high: number) => figure(CENSUS, `US ${who} with 5 to 49 staff`, low * 1000, high * 1000)
const tradeCalls = rate('enquiry', TRADE_CALLS, 'Calls to trade businesses of all kinds: low with under five technicians, high with 25 or more', 0.24, 0.59)
const consults = (who: string, share: number) => rate('enquiry', LAW_LEADS, `Enquiries to ${who} that attend a consultation`, share)

/** One industry: what is not listed is not published. Calls answered and list replies were measured across all industries. */
function industry({ rates, ...own }: Partial<Omit<IndustryFigures, 'rates'>> & { rates?: Partial<FunnelNumbers['rates']> } = {}): IndustryFigures {
  return {
    rates: {
      reached: rate('enquiry', vendor('Invoca', 2026, 'https://invoca.com/reports/the-invoca-lead-conversion-benchmarks-report-2026'), 'Calls answered by a person, all industries', 0.56),
      booked: null,
      showed: null,
      closed: null,
      ...rates,
    },
    sales: [],
    purchasesPerYear: null,
    yearsKept: null,
    costPerLead: null,
    costToWin: null,
    marketingShare: null,
    listResponse: {
      cold: figure(MAIL, 'Email (low) and post (high) to people who never bought, all industries', 0.0012, 0.0128),
      warm: figure(MAIL, 'Post to past customers, all industries', 0.034),
    },
    revenuePerEmployee: null,
    ...own,
  }
}

const lawBudget = figure(LAW_BUDGETS, 'US law firms: half spend this much', 0.01, 0.05)
const lawStaff = perEmployee('law firms', 219, 270)

export const FUNNEL_FIGURES: Record<string, IndustryFigures> = {
  roofing: industry({
    rates: { booked: tradeCalls },
    sales: [sale('Roof Replacement', fixr(2026, 'roof-replacement'), 7500, 14000), sale('Roof Repair', fixr(2026, 'repair-roof'), 400, 1900)],
    costPerLead: bothAds('roofing', 65.8, 228.15),
    revenuePerEmployee: perEmployee('roofing contractors', 299, 344),
  }),
  hvac: industry({
    rates: { booked: rate('enquiry', TRADE_CALLS, 'Calls to HVAC businesses', 0.38) },
    sales: [
      sale('AC Repair', fixr(2026, 'air-conditioner-repair'), 250, 700, 'service'),
      sale('Tune-Up', fixr(2026, 'hvac-maintenance'), 150, 350, 'service'),
      sale('New AC', fixr(2026, 'air-conditioner-installation'), 5000, 12000, 'install'),
      sale('New Furnace', fixr(2026, 'furnace'), 2800, 7500, 'install'),
    ],
    costPerLead: bothAds('heating and cooling', 76.45, 129.02),
    revenuePerEmployee: perEmployee('plumbing, heating and cooling contractors', 205, 271),
    kinds: {
      install: { rates: { closed: rate('showed', page('ACHR News', 2026, 'https://www.achrnews.com/articles/165799-survey-reveals-strategies-to-boost-hvac-close-rates-by-double-digits'), 'Install quotes from residential contractors', 0.45) } },
    },
  }),
  plumbing: industry({
    rates: { booked: rate('enquiry', TRADE_CALLS, 'Calls to plumbing businesses', 0.43) },
    sales: [
      sale('Drain Clearing', fixr(2025, 'plumbing'), 100, 500),
      sale('Leak Repair', fixr(2025, 'plumbing'), 150, 350),
      sale('Water Heater', fixr(2025, 'plumbing'), 600, 3500),
      sale('Repipe', fixr(2025, 'plumbing'), 4000, 12000),
    ],
    costPerLead: bothAds('plumbing', 56.9, 129.02),
    revenuePerEmployee: perEmployee('plumbing, heating and cooling contractors', 205, 271),
  }),
  pest: industry({
    rates: { booked: tradeCalls },
    sales: [
      sale('One-Time Visit', fixr(2025, 'pest-control'), 158, 288),
      sale('Quarterly Visit', fixr(2025, 'pest-control'), 98, 178),
      sale('Termite Treatment', fixr(2025, 'termite-exterminator'), 450, 2000),
    ],
    yearsKept: figure(page('Rentokil Initial', 2025, 'https://www.sec.gov/Archives/edgar/data/930157/000110465926034062/rto-20251231xex15d1.htm'), 'One national company that keeps 80.5% of customers a year', 5.1),
    costPerLead: searchAds('pest control', 39.25, vendor('LocaliQ', 2021, 'https://localiq.com/blog/home-services-advertising-benchmarks/')),
    revenuePerEmployee: perEmployee('pest control companies', 111, 132),
  }),
  medspa: industry({
    rates: {
      booked: rate('enquiry', CLINIC_LEADS, 'Enquiries to aesthetics and cosmetic surgery practices: low from marketing, high from referrals', 0.381, 0.492),
      showed: rate('booked', vendor('Zenoti', 2025, 'https://www.zenoti.com/thecheckin/medspa-cancellation-rate'), 'Med spa bookings neither cancelled nor missed', 0.82),
    },
    sales: [sale('Visit', vendor('Zenoti', 2025, 'https://www.zenoti.com/en-uk/thecheckin/the-2026-beauty-and-wellness-benchmark-report-medspa-edition'), 216, 484, undefined, 'Med spas: the middle one to the best tenth')],
    costPerLead: figure(SEARCH_ADS, 'Search ads, beauty and physician practices (nearest measured)', 39.25, 40.04),
    marketingShare: figure(page('American Med Spa Association', 2024, 'https://americanmedspa.org/blog/industry-experts-weigh-in-to-help-answer-how-much-should-i-spend-on-med-spa-marketing'), 'US med spas, the whole range: the average is 7%', 0.02, 0.15),
    revenuePerEmployee: perEmployee('personal care businesses (nearest measured)', 53, 84),
  }),
  dental: industry({
    rates: {
      booked: rate('enquiry', vendor('Liine', 2023, 'https://www.liine.com/wp-content/uploads/dlm_uploads/2024/02/Dentistry-Marketing-Benchmark-Report-2024.pdf'), 'New-patient enquiries to US dental practices', 0.571),
      closed: rate('showed', vendor('Henry Schein One', 2026, 'https://henryscheinone.com/insights/blogs/dental-practice-performance-checklist-2026'), 'Recommended treatment patients accept: usual to the best tenth', 0.45, 0.75),
    },
    sales: [
      sale('Exam, Cleaning And X-Rays', DENTAL_COSTS, 50, 350),
      sale('Porcelain Crown', DENTAL_COSTS, 1399),
      sale('Dental Implant', DENTAL_COSTS, 4344),
      sale('Clear Aligners', DENTAL_COSTS, 5108),
    ],
    yearsKept: figure(page('Dental Economics', 2019, 'https://dentaleconomics.com/practice/article/16386274/patient-attrition-3-steps-to-finding-a-hidden-gold-mine'), 'Practices that lose 17% to 25% of patients a year', 4, 5.9),
    costPerLead: searchAds('dentists', 72.97),
    revenuePerEmployee: perEmployee('dental offices', 140, 155),
  }),
  pt: industry({
    rates: {
      booked: rate('enquiry', CLINIC_LEADS, 'Enquiries to orthopedic practices (nearest measured)', 0.687),
      showed: rate('booked', page('University of Nevada, Las Vegas', 2015, 'https://oasis.library.unlv.edu/thesesdissertations/2323/'), 'Visits kept at US outpatient physical therapy clinics', 0.896),
    },
    costPerLead: searchAds('physicians (nearest measured)', 40.04),
    revenuePerEmployee: perEmployee('therapy practices', 81, 100),
  }),
  injury: industry({
    rates: { showed: consults('injury law firms', 0.07) },
    costPerLead: searchAds('attorneys', 131.63),
    marketingShare: lawBudget,
    revenuePerEmployee: lawStaff,
  }),
  mortgage: industry({
    rates: { closed: rate('showed', page('Mortgage Bankers Association', 2025, 'https://newslink.mba.org/?p=264486'), 'Loan applications that close', 0.55, 0.69) },
    costPerLead: searchAds('finance and insurance (nearest measured)', 74.44),
    revenuePerEmployee: perEmployee('mortgage brokers', 177, 248),
  }),
  realestate: industry({
    rates: { closed: rate('enquiry', page('HousingWire', 2020, 'https://develop.housingwire.com/articles/what-conversion-rate-should-real-estate-agents-expect-when-they-purchase-leads'), 'Online leads that agents buy', 0.005, 0.03) },
    costPerLead: figure([LOCAL_ADS, SEARCH_ADS], 'Google pay-per-lead ads (low) and search ads (high), real estate', 15.3, 102.51),
    revenuePerEmployee: perEmployee('real estate offices', 424, 565),
  }),
  clinic: industry({
    rates: {
      booked: rate('enquiry', CLINIC_LEADS, 'Enquiries to specialty practices', 0.543),
      showed: rate('booked', page('Health Policy', 2018, 'https://econpapers.repec.org/RePEc:eee:hepoli:v:122:y:2018:i:4:p:412-421'), 'Medical appointments kept, the average across studies worldwide', 0.77),
    },
    sales: [
      sale('Primary Care Visit Without Insurance', vendor('Zocdoc', 2026, 'https://www.zocdoc.com/blog/guides/how-much-does-a-primary-care-visit-cost-without-insurance/'), 40, 300),
      sale('Membership, A Month', vendor('Elation Health', 2026, 'https://www.elationhealth.com/resources/blogs/the-state-of-dpc-what-a-new-report-reveals-about-its-growth-and-sustainability'), 98.64, 98.64, 'dpc', 'US direct primary care practices, the average'),
    ],
    costPerLead: searchAds('physicians', 40.04),
    revenuePerEmployee: perEmployee('physician offices', 194, 234),
  }),
  gym: industry({
    costPerLead: searchAds('health and fitness', 67.36),
    revenuePerEmployee: perEmployee('fitness centers', 45, 62),
    kinds: {
      coached: { yearsKept: figure(page('CrossFit', 2026, 'https://www.crossfit.com/wp-content/uploads/2026/07/29170359/Ben-The-3-Shift-CFOCC2026.pdf'), 'CrossFit gyms that lose 5.5% (usual) or 2.7% (best tenth) of members a month', 1.5, 3.1) },
    },
  }),
  restaurant: industry({
    sales: [sale('Private Event', vendor('Tripleseat', 2024, 'https://tripleseat.com/blog/a-look-back-at-2024-in-events-celebrating-tripleseat-customers-generating-billions-in-event-revenue/'), 3000, 3000, 'events', 'Venues using one event-booking system, the average')],
    costPerLead: searchAds('restaurants', 30.57),
    revenuePerEmployee: perEmployee('full-service restaurants', 65, 97),
    kinds: { events: { revenuePerEmployee: perEmployee('caterers', 74, 108) } },
  }),
  property: industry({
    rates: { closed: rate('enquiry', vendor('ManageMyProperty', 2026, 'https://www.managemyproperty.com/services/sign-up'), 'Leads that management companies buy', 0.25) },
    yearsKept: figure(vendor('Fourandhalf', 2024, 'https://fourandhalf.com/customer-churn/'), 'Management companies that lose 25% of owners a year', 4),
    costPerLead: searchAds('real estate (nearest measured)', 102.51),
    revenuePerEmployee: perEmployee('property managers', 116, 186),
  }),
  moving: industry({
    rates: { closed: rate('enquiry', vendor('SmartMoving', 2026, 'https://www.smartmoving.com/blog/2026-moving-company-sales-benchmarks'), 'Leads to 484 moving companies in the US and Canada', 0.39) },
    sales: [sale('Local Move', fixr(2025, 'movers'), 800, 2500, 'local'), sale('Long-Distance Move', fixr(2025, 'movers'), 1500, 3500, 'long')],
    revenuePerEmployee: perEmployee('household movers', 121, 144),
  }),
  detailing: industry({
    sales: [
      sale('Full Detail', vendor('Housecall Pro', 2026, 'https://www.housecallpro.com/resources/how-much-to-charge-for-car-detailing/'), 140, 250, 'mobile'),
      sale('Interior Detail', vendor('Airtasker', 2023, 'https://www.airtasker.com/us/car-detailing/price/car-detailing-cost'), 121, 234, 'mobile'),
      sale('Paint Protection Film', page('ThePricer', 2026, 'https://www.thepricer.org/how-much-does-paint-protection-film-ppf-cost/'), 1195, 6000, 'coating'),
    ],
    costPerLead: searchAds('car repair (nearest measured)', 29.96),
    revenuePerEmployee: perEmployee('car washes (nearest measured)', 62, 107),
  }),
  trucking: industry({
    sales: [sale('Trip', page('OOIDA Foundation', 2022, 'https://www.ooida.com/wp-content/uploads/2022/05/2022-Owner-Operator-Survey.pdf'), 1200, 1200, undefined, 'US owner-operators paid per trip, the middle one')],
    costPerLead: searchAds('industrial and commercial (nearest measured)', 75.19),
    revenuePerEmployee: perEmployee('long-distance carriers', 300, 400),
  }),
  cleaning: industry({
    sales: [
      sale('House Cleaning Visit', fixr(2025, 'house-cleaning'), 150, 250, 'home'),
      sale('Cleaning Every Two Weeks, A Year', fixr(2025, 'house-cleaning'), 1560, 8320, 'home'),
      sale('Commercial Contract, A Month', vendor('Jobber', 2026, 'https://www.getjobber.com/academy/cleaning/is-a-cleaning-business-profitable/'), 850, 2200, 'commercial', 'Small commercial cleaners, per client'),
    ],
    costPerLead: searchAds('cleaning', 46.99, HOME_ADS),
    revenuePerEmployee: perEmployee('cleaning companies', 57, 82),
    kinds: { commercial: { costPerLead: figure(LOCAL_ADS, 'Google pay-per-lead ads, commercial cleaning', 34.01) } },
  }),
  roadside: industry({
    sales: [
      sale('Private Tow', page('SuperMoney', 2024, 'https://www.supermoney.com/how-much-does-it-cost-to-tow-a-car'), 109, 109, 'cash'),
      sale('Police Tow', page('City of Houston', 2021, 'https://pwehelp.houstontx.gov/council/committees/rna/20211214/Non-Consent-Tow.pdf'), 174, 174, 'police', 'The set price in one large city'),
    ],
    costPerLead: searchAds('car repair (nearest measured)', 29.96),
    revenuePerEmployee: perEmployee('towing companies', 145, 171),
  }),
  salon: industry({
    sales: [
      sale('Hair Visit', SALON_TICKETS, 77, 114, 'hair', 'Hair-only (low) and full-service (high) salons'),
      sale('Barber Visit', SALON_TICKETS, 34, 34, 'barber', 'Barbershops, the middle one'),
      sale('Nail Visit', SALON_TICKETS, 73, 73, 'nails', 'Nail salons, the middle one'),
      sale('Spa Visit', SALON_TICKETS, 103, 144, 'spa', 'Spas, the middle one: without (low) and with (high) memberships'),
    ],
    costPerLead: searchAds('beauty and personal care', 39.25),
    revenuePerEmployee: perEmployee('beauty salons', 59, 69),
    kinds: {
      barber: {
        purchasesPerYear: figure(vendor('SQUIRE', 2026, 'https://getsquire.com/barbershop-trends-insights-report'), 'Clients of US barbershops using one booking system', 7),
        revenuePerEmployee: perEmployee('barbershops', 51, 75),
      },
      nails: { revenuePerEmployee: perEmployee('nail salons', 59, 66) },
    },
  }),
  contractor: industry({
    rates: { booked: tradeCalls },
    sales: [sale('Kitchen Remodel', fixr(2026, 'kitchen-remodeling'), 15000, 45000), sale('Bathroom Remodel', fixr(2026, 'bathroom-remodeling'), 6000, 18000)],
    costPerLead: bothAds('general contracting', 50.17, 165.67),
    revenuePerEmployee: perEmployee('residential remodelers', 277, 356),
  }),
  law: industry({
    rates: { showed: consults('law firms of all kinds', 0.14) },
    sales: [sale('Divorce', page('Motley Fool Money', 2025, 'https://www.fool.com/money/research/average-cost-of-divorce/'), 7000, 11300, 'family', 'US divorces: the middle one and the average')],
    costPerLead: searchAds('attorneys', 131.63),
    marketingShare: lawBudget,
    revenuePerEmployee: lawStaff,
    kinds: {
      family: { rates: { showed: consults('family law firms', 0.12) } },
      estate: { rates: { showed: consults('estate planning firms', 0.27) } },
      criminal: { rates: { showed: consults('criminal defense firms', 0.08) } },
    },
  }),
  online: industry({
    rates: { reached: null },
    costPerLead: searchAds('business services', 93.69),
    kinds: {
      agency: {
        yearsKept: figure(vendor('AgencyAnalytics', 2025, 'https://techintelpro.com/news/agencyanalytics-releases-2025-marketing-agency-benchmarks-report'), 'How long clients stay at 43% of marketing agencies', 2, 5),
        revenuePerEmployee: perEmployee('marketing consultants', 198, 287),
      },
    },
  }),
}
