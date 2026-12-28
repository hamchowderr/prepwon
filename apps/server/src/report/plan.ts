import { ADS_ASK } from '@prepwon/research';

/**
 * What every pre-call report fills in about the business that booked. Each
 * item comes back found, with the words and page it rests on, or not found,
 * with what was checked and a question for the call.
 */
export interface ChecklistItem {
  name: string;
  displayName: string;
  description: string;
  /** A list of short items, or one value. */
  type: 'string' | 'array';
  /** The question to ask on the call when nothing was found. */
  ask: string;
  /** Measured in code by the research steps (`Gathered.measured`); the model never fills it. */
  measured?: boolean;
}

export const REPORT_CHECKLIST: ChecklistItem[] = [
  {
    name: 'company_description',
    displayName: 'What They Do',
    description: 'What the business sells and to whom, in one or two sentences, from its own pages',
    type: 'string',
    ask: 'In a sentence, what do you sell and who buys it?',
  },
  {
    name: 'industry',
    displayName: 'Industry',
    description: 'The industry the business works in, in two or three words (for example "residential roofing")',
    type: 'string',
    ask: 'How would you describe your industry?',
  },
  {
    name: 'services',
    displayName: 'Services',
    description: 'The main services or products the business offers',
    type: 'array',
    ask: 'Which services bring in most of your work?',
  },
  {
    name: 'target_customers',
    displayName: 'Customers',
    description: 'Who the business sells to: customer type, size or area',
    type: 'string',
    ask: 'Who is your best customer?',
  },
  {
    name: 'location',
    displayName: 'Location',
    description: 'Where the business is based: city and state or country',
    type: 'string',
    ask: 'Which areas do you serve?',
  },
  {
    name: 'years_in_business',
    displayName: 'Years In Business',
    description: 'How long the business has run, from its BBB profile, its own pages or its oldest Google review',
    type: 'array',
    ask: 'How long have you been in business?',
    measured: true,
  },
  {
    name: 'how_customers_buy',
    displayName: 'How Customers Buy',
    description:
      'How a new customer gets a price, books or buys, as the website shows it: quote form, phone, online booking, checkout, and any reply time it promises',
    type: 'string',
    ask: 'When someone new gets in touch, what happens next?',
  },
  {
    name: 'site_links',
    displayName: 'Booking And Contact Links',
    description: 'Each booking, quote, contact, phone, email or scheduler link on the pages read, opened to see whether it still works',
    type: 'array',
    ask: 'When did someone last try booking through your own website?',
    measured: true,
  },
  {
    name: 'site_speed',
    displayName: 'Mobile Site Speed',
    description: "The home page's speed on a phone, from Google PageSpeed Insights and Chrome UX Report field data",
    type: 'array',
    ask: 'How does your website feel when you open it on your phone?',
    measured: true,
  },
  {
    name: 'search_rankings',
    displayName: 'Search Rankings By Service',
    description: "Each service found, with the domain's best Google position for it and the ranking page, or no ranking found",
    type: 'array',
    ask: 'Which of your services do you most want people to find you for on Google?',
    measured: true,
  },
  {
    name: 'map_pack',
    displayName: 'Map Pack Position By Service',
    description: "Each service found, with the business's position among the top 20 on Maps when it is searched for in its city, or not in the top 20",
    type: 'array',
    ask: 'When you search for your own services on Google Maps, where do you come up?',
    measured: true,
  },
  {
    name: 'rating',
    displayName: 'Rating And Reviews',
    description: 'The Maps rating and number of reviews, and whether the monthly trend is rising or falling',
    type: 'string',
    ask: 'How do you get reviews from happy customers today?',
  },
  {
    name: 'review_themes',
    displayName: 'What Reviews Say',
    description: 'What customers praise or complain about in reviews, one short theme each',
    type: 'array',
    ask: 'What do customers most often thank you for, or complain about?',
  },
  {
    name: 'owner_replies',
    displayName: 'Owner Replies To Reviews',
    description: 'Whether the owner replies to reviews and how often, from the reviews and the rating trend',
    type: 'string',
    ask: 'Who answers your reviews today?',
  },
  {
    name: 'tools_used',
    displayName: 'Tools They Use',
    description: 'Software the business uses that the pages or tool lists show: booking, CRM, phone, chat, payments, website builder',
    type: 'array',
    ask: 'Which tools do you use to book jobs and follow up with customers?',
  },
  {
    name: 'google_ads',
    displayName: 'Google Ads',
    description: 'How many Google ads point to the business, where they show (Search, Maps, YouTube) and when they were first and last shown, from the Google Ads Transparency Center',
    type: 'array',
    ask: ADS_ASK,
    measured: true,
  },
  {
    name: 'clear_next_step',
    displayName: 'Clear Next Step',
    description: "The main book, call or quote button on the home page and its exact words, as the home page shows it",
    type: 'string',
    ask: 'What do you want a new visitor to do first?',
  },
  {
    name: 'prices_payment',
    displayName: 'Prices And Payment',
    description: 'Whether the site states prices, insurance taken, financing or private pay, and what it says',
    type: 'string',
    ask: 'What do new customers most often ask about price or payment?',
  },
  {
    name: 'services_not_promoted',
    displayName: 'Services Not Promoted',
    description: 'Services the business offers that have no page of their own among the pages read and no mention on the home page, one each',
    type: 'array',
    ask: 'Is there a service you offer that few people know about?',
  },
  {
    name: 'reviews_on_site',
    displayName: 'Reviews On The Website',
    description: 'Whether the website shows reviews or testimonials, and where',
    type: 'string',
    ask: 'Where do you show reviews today?',
  },
  {
    name: 'lead_tracking',
    displayName: 'Lead Tracking',
    description: 'Analytics, ad pixels, call tracking and CRM tools found on the website or in its tool list, one each',
    type: 'array',
    ask: 'How do you know where each new customer came from?',
  },
  {
    name: 'reply_speed',
    displayName: 'Reply Speed',
    description: 'Any reply time the website promises, and tools found that send alerts or texts when an enquiry comes in',
    type: 'string',
    ask: 'When a form comes in, who sees it and how fast do they reply?',
  },
  {
    name: 'profile_upkeep',
    displayName: 'Profile Upkeep',
    description: 'What the Maps listing shows: hours, categories, phone and website, and how many recent reviews include customer photos',
    type: 'string',
    ask: 'How often do you add photos or posts to your Google profile?',
  },
  {
    name: 'hiring',
    displayName: 'Hiring',
    description: 'Roles the business is hiring for now, from job posts or its careers page',
    type: 'array',
    ask: 'Are you hiring, and for which roles?',
  },
  {
    name: 'industry_problems',
    displayName: 'Usual Problems In The Industry',
    description:
      'What usually goes wrong for businesses in this industry in getting enquiries, turning them into customers, getting repeat business, pricing or keeping costs down, from industry articles, surveys or trade bodies. One short problem each.',
    type: 'array',
    ask: 'What makes it hard to grow a business like yours right now?',
  },
];

/** The items the checklist model fills in: everything not measured in code. */
export const MODEL_CHECKLIST = REPORT_CHECKLIST.filter((f) => !f.measured);

/** The label shown for a field name. */
export const FIELD_LABELS: Record<string, string> = Object.fromEntries(REPORT_CHECKLIST.map((f) => [f.name, f.displayName]));
