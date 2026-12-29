import type { FormAnswer, Lever, WorkStage } from '@prepwon/domain';

/**
 * The made-up owners the preview's calls are with. Every business, person and
 * number here is invented, and every address ends in `.example`.
 */
export interface Business {
  id: string;
  company: string;
  person: string;
  /** Matched to the shared playbooks by its words. */
  industry: string;
  place: string;
  about: string;
  services: string[];
  tools: string[];
  rating: string;
  /** How a customer gets in touch today, as the site shows it. */
  buying: string;
  problems: { lever: Lever; /** The part of the business it sits in. Left out when the lever says it. */ stage?: WorkStage; problem: string; quote: string; page: string; ask: string; /** What the owner answers on the call. */ answer: string }[];
  /** What they want, in their words. */
  goal: string;
  /** What made them book the call. Left out when nobody asked. */
  booked?: string;
  /** What they answer when asked for each number; `value` is a year, or a share. A number left out was never asked. */
  said: Partial<Record<Lever, { value: number; quote: string }>>;
  /** The library services that would fix it, main one first. */
  fixes: string[];
}

export const BUSINESSES: Business[] = [
  {
    id: 'cedar-roofing', company: 'Cedar Ridge Roofing', person: 'Dana Ortiz', industry: 'Residential roofing', place: 'Boise, Idaho',
    about: 'Roof repairs and replacements for homeowners across the valley, family run since 2009.',
    services: ['Roof Replacement', 'Storm Repair', 'Gutter Installation', 'Roof Inspections'], tools: ['WordPress', 'QuickBooks', 'Google Analytics'],
    rating: '4.6 from 212 reviews, rising', buying: 'A contact form and a phone number. The form promises an answer within two business days.',
    problems: [
      { lever: 'conv', stage: 'reached', problem: 'Calls during jobs may go to voicemail.', quote: 'Leave a message and we will call you back within two business days', page: '/contact', ask: 'When you are on a roof and the phone rings, what happens to that call?', answer: 'Half of them go to voicemail, and most never call back.' },
      { lever: 'sale', problem: 'Quotes go out as one price with no choices.', quote: 'We will send you a single, honest price', page: '/quotes', ask: 'What does a customer see when you send a quote?', answer: 'One number on a page. They either say yes or go quiet.' },
    ],
    goal: 'I want both crews booked through spring without hiring another person for the office.',
    said: { leads: { value: 960, quote: 'About eighty a month in the busy season.' }, conv: { value: 0.3, quote: 'Maybe three in ten turn into a job.' }, sale: { value: 12000, quote: 'A full roof is around twelve thousand.' } },
    fixes: ['missed-call-text', 'quote-follow-up', 'tiered-options'],
  },
  {
    id: 'bright-dental', company: 'Bright Harbor Dental', person: 'Priya Raman', industry: 'Dental practice', place: 'Tacoma, Washington',
    about: 'A two-dentist family practice offering cleanings, implants and clear aligners.',
    services: ['Cleanings', 'Implants', 'Clear Aligners', 'Emergency Visits'], tools: ['Dentrix', 'Wix', 'Meta Pixel'],
    rating: '4.8 from 341 reviews, steady', buying: 'A Request An Appointment form. No times are shown and the office calls back.',
    problems: [
      { lever: 'tx', problem: 'Patients can leave without their next visit booked.', quote: 'Call us when you are due for your next cleaning', page: '/patients', ask: 'When someone finishes a cleaning, how is the next one booked?', answer: 'About one in four walk out without booking, and we forget to chase them.' },
      { lever: 'conv', stage: 'booked', problem: 'New patients cannot see an open time.', quote: 'Request an appointment and our team will reach out', page: '/appointments', ask: 'How long does a new patient wait to hear back?', answer: 'A day, sometimes two if the front desk is slammed.' },
    ],
    goal: 'I want the hygiene chairs full, because an empty chair still costs me the same.',
    said: { leads: { value: 540, quote: 'Around forty-five new patients a month ask about us.' }, conv: { value: 0.6, quote: 'Six in ten end up in the chair.' }, tx: { value: 1.6, quote: 'Less than twice a year, honestly.' }, sale: { value: 280, quote: 'A visit is about two eighty.' } },
    fixes: ['rebooking', 'online-booking', 'reactivation'],
  },
  {
    id: 'summit-hvac', company: 'Summit Air Heating & Cooling', person: 'Marcus Bell', industry: 'HVAC', place: 'Denver, Colorado',
    about: 'Heating and cooling installs, repairs and tune-ups for homes, with nine technicians.',
    services: ['AC Repair', 'Furnace Installation', 'Tune-Ups', 'Duct Cleaning'], tools: ['ServiceTitan', 'Google Ads', 'CallRail'],
    rating: '4.4 from 518 reviews, falling', buying: 'Phone first, with a form for estimates. Emergency calls go to an answering service after six.',
    problems: [
      { lever: 'conv', stage: 'closed', problem: 'System quotes can sit open with no follow-up.', quote: 'Your estimate is good for 30 days', page: '/estimates', ask: 'What happens to a system quote after you send it?', answer: 'The tech means to call, then the next job starts. We have sixty open right now.' },
      { lever: 'tx', problem: 'Repair customers may never hear about a maintenance plan.', quote: 'Ask your technician about our comfort club', page: '/comfort-club', ask: 'How does a repair customer end up on a plan?', answer: 'If the tech remembers to bring it up. Most do not.' },
    ],
    goal: 'I am tired of slow shoulder months. I want installs on the board in March.',
    said: { leads: { value: 2400, quote: 'Two hundred a month, more in July.' }, conv: { value: 0.35, quote: 'We close about thirty-five percent.' }, sale: { value: 6800, quote: 'Installs average sixty-eight hundred.' }, margin: { value: 0.42, quote: 'Forty-two cents on the dollar before overhead.' } },
    fixes: ['quote-follow-up', 'reactivation', 'crm-reporting'],
  },
  {
    id: 'oakline-pm', company: 'Oakline Property Management', person: 'Helen Fischer', industry: 'Property management', place: 'Austin, Texas',
    about: 'Manages 420 rental homes and small apartment buildings for private owners.',
    services: ['Rental Management', 'Tenant Screening', 'Maintenance', 'Owner Reporting'], tools: ['AppFolio', 'Outlook'],
    rating: '3.9 from 97 reviews, steady', buying: 'A form for owners and a separate tenant portal. The owner form asks for eleven fields.',
    problems: [
      { lever: 'margin', problem: 'Maintenance requests may be typed into two systems by hand.', quote: 'Email maintenance and our coordinator will create your work order', page: '/tenants', ask: 'Who turns a tenant email into a work order?', answer: 'Two people, all day. It gets typed into the portal and then into a spreadsheet.' },
      { lever: 'leads', stage: 'reached', problem: 'Owners who ask about management may wait for a reply.', quote: 'We respond to owner inquiries within 3 to 5 days', page: '/owners', ask: 'When an owner fills in that form, who calls them?', answer: 'Me, when I get to it.' },
    ],
    booked: 'An owner left us because nobody called back for four days.',
    goal: 'I want to add a hundred doors without adding two more coordinators.',
    said: { leads: { value: 180, quote: 'Fifteen owners a month reach out.' }, conv: { value: 0.2, quote: 'One in five signs.' }, sale: { value: 1900, quote: 'A door brings in about nineteen hundred a year.' } },
    fixes: ['admin-automation', 'speed-to-lead', 'crm-reporting'],
  },
  {
    id: 'lumen-medspa', company: 'Lumen Med Spa', person: 'Sofia Marchetti', industry: 'Med spa', place: 'Scottsdale, Arizona',
    about: 'Injectables, laser treatments and skin care from three licensed providers.',
    services: ['Injectables', 'Laser Hair Removal', 'Facials', 'Memberships'], tools: ['Vagaro', 'Instagram', 'Meta Pixel'],
    rating: '4.9 from 288 reviews, rising', buying: 'Online booking for facials. Everything else says to call or send a message.',
    problems: [
      { lever: 'conv', stage: 'reached', problem: 'Consult requests sent at night may wait until morning.', quote: 'DM us to book your consult', page: '/injectables', ask: 'Who answers the messages that come in after you close?', answer: 'Nobody. We wake up to twenty of them and half have booked somewhere else.' },
      { lever: 'tx', problem: 'Injectable clients may not be reminded when they are due.', quote: 'Results last three to four months', page: '/faq', ask: 'How does a client know it is time to come back?', answer: 'They notice in the mirror. We do not send anything.' },
    ],
    goal: 'I want a steady month instead of a great week and a dead week.',
    said: { leads: { value: 1500, quote: 'A hundred and twenty-five a month, mostly messages.' }, conv: { value: 0.4, quote: 'Four in ten come in.' }, tx: { value: 2.2, quote: 'A bit over twice a year.' }, sale: { value: 460, quote: 'Four sixty a visit.' } },
    fixes: ['speed-to-lead', 'rebooking', 'review-requests'],
  },
  {
    id: 'swift-movers', company: 'Swiftline Moving', person: 'Andre Coleman', industry: 'Moving company', place: 'Columbus, Ohio',
    about: 'Local and long-distance moves with six trucks and seasonal crews.',
    services: ['Local Moves', 'Long-Distance Moves', 'Packing', 'Storage'], tools: ['SmartMoving', 'Google Ads'],
    rating: '4.3 from 176 reviews, rising', buying: 'A quote form that asks for the move date and size, then a call back.',
    problems: [
      { lever: 'conv', stage: 'reached', problem: 'Quote requests may go to several movers before anyone calls.', quote: 'We will call you with your free quote', page: '/quote', ask: 'How fast do you reach someone who asks for a quote?', answer: 'An hour if we are lucky. By then they have talked to three movers.' },
      { lever: 'sale', problem: 'Packing and storage are listed but not offered with the quote.', quote: 'Ask us about packing and storage', page: '/services', ask: 'When do customers hear about packing?', answer: 'Usually when we show up and nothing is boxed.' },
    ],
    goal: 'I want to be the first call back, every time.',
    said: { leads: { value: 1800, quote: 'About a hundred and fifty a month.' }, conv: { value: 0.22, quote: 'Twenty-two percent, give or take.' }, sale: { value: 1450, quote: 'Fourteen fifty for a local move.' } },
    fixes: ['speed-to-lead', 'tiered-options', 'review-requests'],
  },
  {
    id: 'harbor-law', company: 'Whitlock Family Law', person: 'Grace Whitlock', industry: 'Law firm', place: 'Portland, Oregon',
    about: 'Divorce, custody and mediation from a three-attorney firm.',
    services: ['Divorce', 'Custody', 'Mediation'], tools: ['Clio', 'WordPress'],
    rating: '4.7 from 64 reviews, steady', buying: 'A phone number and a form. Consultations are paid and booked by the office.',
    problems: [
      { lever: 'conv', stage: 'reached', problem: 'First-time callers may reach a voicemail after five.', quote: 'Office hours are Monday to Friday, 9 to 5', page: '/contact', ask: 'What does someone hear when they call at seven in the evening?', answer: 'A recording. People do not leave messages about a divorce.' },
      { lever: 'margin', problem: 'Intake details may be retyped into the case system.', quote: 'Print and complete the intake packet', page: '/new-clients', ask: 'What happens to the intake packet when it comes back?', answer: 'My paralegal types it all in. Forty minutes each.' },
    ],
    goal: 'I want my paralegal doing paralegal work, not data entry.',
    said: { leads: { value: 420, quote: 'Thirty-five a month.' }, conv: { value: 0.25, quote: 'A quarter retain us.' }, sale: { value: 5200, quote: 'Fifty-two hundred is typical.' } },
    fixes: ['voice-agent', 'admin-automation', 'online-booking'],
  },
  {
    id: 'ironworks-gym', company: 'Ironworks Fitness', person: 'Tyrell Banks', industry: 'Gym', place: 'Charlotte, North Carolina',
    about: 'A strength gym with group classes and personal training, 610 members.',
    services: ['Memberships', 'Group Classes', 'Personal Training'], tools: ['Mindbody', 'Instagram'],
    rating: '4.8 from 153 reviews, rising', buying: 'A free trial form, then a tour with the front desk.',
    problems: [
      { lever: 'tx', problem: 'Members can stop coming weeks before they cancel.', quote: 'Cancel anytime with 30 days notice', page: '/membership', ask: 'How do you spot someone who has stopped coming?', answer: 'We do not, until the cancel form lands. Five percent leave every month.' },
      { lever: 'conv', stage: 'closed', problem: 'Trial sign-ups may not be followed up.', quote: 'Claim your free week', page: '/trial', ask: 'What happens after someone claims the free week?', answer: 'They get one email. One in three never shows up.' },
    ],
    booked: 'January is coming, and last year we lost half the free weeks we gave out.',
    goal: 'I want to stop refilling a leaky bucket every January.',
    said: { leads: { value: 1080, quote: 'Ninety trials a month.' }, conv: { value: 0.33, quote: 'A third join.' }, sale: { value: 79, quote: 'Seventy-nine a month.' } },
    fixes: ['reactivation', 'speed-to-lead', 'crm-reporting'],
  },
  {
    id: 'coastal-clean', company: 'Coastal Shine Cleaning', person: 'Renee Dubois', industry: 'Cleaning service', place: 'Charleston, South Carolina',
    about: 'Recurring home cleaning and move-out cleans with fourteen cleaners.',
    services: ['Recurring Cleaning', 'Deep Cleaning', 'Move-Out Cleaning'], tools: ['Jobber', 'Squarespace'],
    rating: '4.5 from 131 reviews, steady', buying: 'A quote form. Prices are sent by email the same day.',
    problems: [
      { lever: 'tx', problem: 'One-time customers may never be asked to go recurring.', quote: 'Book a one-time or recurring clean', page: '/book', ask: 'What do you send someone after a one-time clean?', answer: 'An invoice. That is it, and maybe one in ten comes back.' },
      { lever: 'leads', problem: 'Happy customers may not be asked for a review.', quote: 'We love feedback', page: '/about', ask: 'How do you ask for reviews today?', answer: 'I ask when I remember.' },
    ],
    booked: 'A friend with a cleaning company told me you set hers up, and she stopped working Sundays.',
    goal: 'I want eighty percent of the calendar to be recurring homes.',
    said: { leads: { value: 720, quote: 'Sixty requests a month.' }, conv: { value: 0.45, quote: 'Just under half book.' }, tx: { value: 6, quote: 'Six times a year on average.' }, sale: { value: 190, quote: 'One ninety a clean.' } },
    fixes: ['reactivation', 'review-requests', 'online-booking'],
  },
  {
    id: 'northside-plumbing', company: 'Northside Plumbing Co.', person: 'Walt Jennings', industry: 'Plumbing', place: 'Minneapolis, Minnesota',
    about: 'Repairs, water heaters and repipes for homes, five vans.',
    services: ['Drain Cleaning', 'Water Heaters', 'Repipes'], tools: ['Housecall Pro'],
    rating: '4.2 from 89 reviews, falling', buying: 'Phone only. The website lists hours and one number.',
    problems: [
      { lever: 'leads', stage: 'reached', problem: 'Calls can go unanswered while everyone is on a job.', quote: 'Call us today', page: '/', ask: 'Who picks up when all five vans are out?', answer: 'My wife, if she is home. We miss ten a day easy.' },
      { lever: 'conv', stage: 'closed', problem: 'Estimates can go quiet with no follow-up.', quote: 'Free estimates on every job', page: '/services', ask: 'What happens to an estimate nobody answers?', answer: 'It dies in my truck.' },
    ],
    booked: 'I missed a repipe last week because my phone was in the truck.',
    goal: 'I want to stop losing work to whoever answers the phone first.',
    said: { leads: { value: 3000, quote: 'Two fifty a month call in.' }, conv: { value: 0.5, quote: 'Half of the ones we pick up.' }, sale: { value: 640, quote: 'Six forty a ticket.' } },
    fixes: ['voice-agent', 'missed-call-text', 'quote-follow-up'],
  },
  {
    id: 'gloss-detail', company: 'Gloss Garage Detailing', person: 'Jamal Whitaker', industry: 'Car detailing', place: 'Tampa, Florida',
    about: 'Mobile and in-shop detailing, ceramic coating and paint correction.',
    services: ['Full Detail', 'Ceramic Coating', 'Paint Correction'], tools: ['Square', 'Instagram'],
    rating: '5.0 from 74 reviews, rising', buying: 'Text to book. Prices are listed from a starting price.',
    problems: [
      { lever: 'sale', problem: 'Coating is listed but not compared with a basic detail.', quote: 'Details starting at $180', page: '/pricing', ask: 'How does a customer choose between a detail and a coating?', answer: 'They pick the cheap one because that is the only price they see.' },
      { lever: 'tx', problem: 'Past customers may not hear from the shop again.', quote: 'See you next time', page: '/thank-you', ask: 'When do you reach out to a past customer?', answer: 'Never. I should.' },
    ],
    booked: 'I saw your video about the missed calls and thought, that is me.',
    goal: 'I want three coatings a week instead of ten washes.',
    said: { leads: { value: 600, quote: 'Fifty texts a month.' }, conv: { value: 0.5, quote: 'Half book.' }, sale: { value: 240, quote: 'Two forty right now.' } },
    fixes: ['tiered-options', 'reactivation', 'online-booking'],
  },
  {
    id: 'verde-salon', company: 'Verde Hair Studio', person: 'Camila Reyes', industry: 'Salon', place: 'San Diego, California',
    about: 'Color, cuts and extensions with eight stylists.',
    services: ['Color', 'Cuts', 'Extensions'], tools: ['Vagaro', 'Instagram'],
    rating: '4.7 from 198 reviews, steady', buying: 'Online booking for every stylist, with a deposit for color.',
    problems: [
      { lever: 'tx', problem: 'Clients can leave without the next visit booked.', quote: 'Book your next visit online', page: '/visit', ask: 'How many leave with the next visit on the books?', answer: 'Two in five. The rest say they will text.' },
      { lever: 'margin', problem: 'No-shows may leave gaps nobody fills.', quote: 'Please give 24 hours notice', page: '/policies', ask: 'What happens to a chair when someone does not show?', answer: 'It sits empty. We do not have a list to call.' },
    ],
    goal: 'I want every stylist booked two weeks out.',
    said: { leads: { value: 840, quote: 'Seventy new people a month.' }, conv: { value: 0.7, quote: 'Seven in ten book.' }, tx: { value: 4, quote: 'Four times a year.' }, sale: { value: 155, quote: 'One fifty-five.' } },
    fixes: ['rebooking', 'reactivation', 'review-requests'],
  },
  {
    id: 'mesa-builders', company: 'Mesa Build & Remodel', person: 'Owen Hartley', industry: 'General contractor', place: 'Albuquerque, New Mexico',
    about: 'Kitchen, bath and whole-home remodels, about thirty projects a year.',
    services: ['Kitchen Remodels', 'Bath Remodels', 'Additions'], tools: ['Buildertrend', 'Houzz'],
    rating: '4.6 from 58 reviews, steady', buying: 'A long project form, then a site visit within two weeks.',
    problems: [
      { lever: 'conv', stage: 'booked', problem: 'Homeowners may wait weeks between the form and a visit.', quote: 'We will schedule your site visit within 14 days', page: '/start', ask: 'What do homeowners do while they wait for the visit?', answer: 'They call two more builders. I would too.' },
      { lever: 'margin', problem: 'Change orders may be tracked by email.', quote: 'Email your project manager with changes', page: '/process', ask: 'How is a change order approved?', answer: 'A text, mostly. We ate eleven thousand last year.' },
    ],
    booked: 'My estimator quit in October, and quotes have been piling up since.',
    goal: 'I want fewer site visits that go nowhere.',
    said: { leads: { value: 300, quote: 'Twenty-five a month.' }, conv: { value: 0.1, quote: 'One in ten becomes a project.' }, sale: { value: 48000, quote: 'Forty-eight thousand on average.' } },
    fixes: ['speed-to-lead', 'admin-automation', 'tiered-options'],
  },
  {
    id: 'riverbend-clinic', company: 'Riverbend Family Clinic', person: 'Naomi Okafor', industry: 'Medical clinic', place: 'Nashville, Tennessee',
    about: 'Primary care and same-day visits from four providers.',
    services: ['Primary Care', 'Same-Day Visits', 'Physicals'], tools: ['athenahealth', 'Google Analytics'],
    rating: '4.1 from 224 reviews, falling', buying: 'A phone tree with five choices, then a scheduler.',
    problems: [
      { lever: 'conv', stage: 'reached', problem: 'Patients may hang up in the phone tree.', quote: 'Press 4 to schedule', page: '/contact', ask: 'How many callers never reach the scheduler?', answer: 'Thirty percent drop before anyone answers.' },
      { lever: 'tx', problem: 'Yearly physicals may not be recalled.', quote: 'Schedule your annual physical', page: '/services', ask: 'Who reminds patients about their physical?', answer: 'The portal does, and nobody reads the portal.' },
    ],
    goal: 'I want patients to reach a person or a time slot in under a minute.',
    said: { leads: { value: 5400, quote: 'Four fifty calls a month from new patients.' }, conv: { value: 0.55, quote: 'A little over half get in.' }, sale: { value: 165, quote: 'One sixty-five a visit.' } },
    fixes: ['voice-agent', 'online-booking', 'rebooking'],
  },
  {
    id: 'tidewater-pest', company: 'Tidewater Pest Control', person: 'Luis Navarro', industry: 'Pest control', place: 'Norfolk, Virginia',
    about: 'Quarterly pest plans and termite treatment for homes.',
    services: ['Quarterly Plans', 'Termite Treatment', 'Mosquito Control'], tools: ['FieldRoutes'],
    rating: '4.5 from 267 reviews, rising', buying: 'A form and a phone number, with a same-day promise.',
    problems: [
      { lever: 'tx', problem: 'Customers can cancel in the first year without a call.', quote: 'Cancel your plan online', page: '/account', ask: 'What happens when someone cancels in the first ninety days?', answer: 'Nothing. We find out from the report at the end of the month.' },
      { lever: 'conv', stage: 'reached', problem: 'New requests may wait for the office to call.', quote: 'Same-day service available', page: '/', ask: 'How soon does a new request get a call?', answer: 'Same day, but the big guys call in five minutes.' },
    ],
    booked: 'A big chain opened across town, and we are losing the fast calls to them.',
    goal: 'I want to keep the customers I already paid to get.',
    said: { leads: { value: 1320, quote: 'A hundred and ten a month.' }, conv: { value: 0.38, quote: 'Thirty-eight percent sign up.' }, tx: { value: 4, quote: 'Four visits a year.' }, sale: { value: 129, quote: 'One twenty-nine a visit.' } },
    fixes: ['reactivation', 'speed-to-lead', 'crm-reporting'],
  },
  {
    id: 'ember-kitchen', company: 'Ember & Rye Kitchen', person: 'Theo Lindqvist', industry: 'Restaurant', place: 'Madison, Wisconsin',
    about: 'A neighborhood restaurant with private dining and catering.',
    services: ['Dining', 'Private Events', 'Catering'], tools: ['Toast', 'OpenTable'],
    rating: '4.6 from 612 reviews, steady', buying: 'Online reservations. Events and catering go through an email address.',
    problems: [
      { lever: 'leads', stage: 'reached', problem: 'Event requests may sit in a shared inbox.', quote: 'Email events for private dining', page: '/events', ask: 'Who owns the events inbox?', answer: 'Whoever opens it. We lost a wedding last month that way.' },
      { lever: 'tx', problem: 'Regulars may not hear about slow nights.', quote: 'Join our mailing list', page: '/', ask: 'What was the last thing you sent your list?', answer: 'A holiday card. In March.' },
    ],
    goal: 'I want the private room booked every weekend.',
    said: { leads: { value: 240, quote: 'Twenty event requests a month.' }, conv: { value: 0.3, quote: 'Three in ten.' }, sale: { value: 2600, quote: 'Twenty-six hundred an event.' } },
    fixes: ['speed-to-lead', 'reactivation', 'crm-reporting'],
  },
];

export const siteOf = (b: Business) => `https://${b.id}.example`;
export const emailOf = (b: Business) => `${b.person.split(' ')[0]!.toLowerCase()}@${b.id}.example`;
export const businessByEmail = (email: string) => BUSINESSES.find((b) => emailOf(b) === email.toLowerCase());
/** The business a prompt is about, by its name in the text. */
export const businessIn = (text: string) => BUSINESSES.find((b) => text.includes(b.company)) ?? BUSINESSES.find((b) => b.problems.some((p) => text.includes(p.problem)));

/** What they wrote on the booking form. */
export const formOf = (b: Business): FormAnswer[] => [
  { question: 'What would you like help with?', answer: b.goal },
  { question: 'How do customers reach you today?', answer: b.buying },
];
