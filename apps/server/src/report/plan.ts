import type { EnrichFieldDefinitionType, ResearchPlanType } from '@prepwon/research';

/**
 * What a pre-call report researches about the business that booked, and the
 * problems usual for its industry. Fixed in code, so no planner call runs per
 * booking. Every value comes back with the page and quote it rests on.
 */
export const REPORT_PLAN: ResearchPlanType = {
  interpretation: 'Pre-call report: what the business sells and to whom, how its customers buy, what reviews say, and what usually goes wrong in its industry.',
  fields: [
    {
      name: 'company_description',
      displayName: 'What They Do',
      description: 'What the business sells and to whom, in one or two sentences, from its own pages',
      type: 'string',
      examples: [],
      strategy: 'search',
    },
    {
      name: 'industry',
      displayName: 'Industry',
      description: 'The industry the business works in, in two or three words (for example "residential roofing")',
      type: 'string',
      examples: ['residential roofing', 'dental practice', 'marketing agency'],
      strategy: 'search',
    },
    {
      name: 'services',
      displayName: 'Services',
      description: 'The main services or products the business offers',
      type: 'array',
      examples: [],
      strategy: 'search',
    },
    {
      name: 'target_customers',
      displayName: 'Customers',
      description: 'Who the business sells to: customer type, size or area',
      type: 'string',
      examples: [],
      strategy: 'search',
    },
    {
      name: 'location',
      displayName: 'Location',
      description: 'Where the business is based: city and state or country',
      type: 'string',
      examples: [],
      strategy: 'search',
    },
    {
      name: 'how_customers_buy',
      displayName: 'How Customers Buy',
      description:
        'How a new customer gets a price, books or buys, as the website shows it: quote form, phone, online booking, checkout, and any reply time it promises',
      type: 'string',
      examples: [],
      strategy: 'search',
    },
    {
      name: 'review_themes',
      displayName: 'What Reviews Say',
      description: 'What customers praise or complain about in public reviews, one short theme each',
      type: 'array',
      examples: [],
      strategy: 'search',
    },
    {
      name: 'industry_problems',
      displayName: 'Usual Problems In The Industry',
      description:
        'What usually goes wrong for businesses in this industry in getting enquiries, turning them into customers, getting repeat business, pricing or keeping costs down, from industry articles, surveys or trade bodies. One short problem each.',
      type: 'array',
      examples: [],
      strategy: 'search',
    },
  ],
  groups: [
    {
      id: 'company',
      label: 'The business',
      fieldNames: ['company_description', 'industry', 'services', 'target_customers', 'location'],
      strategy: 'search',
      queries: ['{company}', 'site:{domain} about', 'site:{domain} services'],
      preferredSources: ['the business website', 'business listings'],
      instructions: 'Use the business’s own pages first. Listings may confirm the location.',
    },
    {
      id: 'buying',
      label: 'How customers buy',
      fieldNames: ['how_customers_buy'],
      strategy: 'search',
      queries: ['site:{domain} contact', 'site:{domain} quote', 'site:{domain} book'],
      preferredSources: ['the business website'],
      instructions: 'Report only what the pages show a visitor can do. A missing feature is not evidence: some pages may not have been read.',
    },
    {
      id: 'reviews',
      label: 'Reviews',
      fieldNames: ['review_themes'],
      strategy: 'search',
      queries: ['{company} reviews', '{company} {domain} reviews'],
      preferredSources: ['Google reviews', 'Yelp', 'Trustpilot', 'industry review sites'],
      instructions: 'Quote the review words themselves. Themes that several reviews share are better than one-offs.',
    },
    {
      id: 'industry',
      label: 'Usual problems in the industry',
      fieldNames: ['industry_problems'],
      strategy: 'search',
      queries: ['{company} industry', '{company} competitors'],
      preferredSources: ['industry associations', 'trade publications', 'industry surveys'],
      instructions:
        'First name the business’s industry from the company context. Then search for what usually goes wrong for businesses in that industry with getting and keeping customers, pricing and costs. Use industry sources, not pages about this one business. Each problem needs a quote from a page you read.',
    },
  ],
};

/** The fields as `enrichRow` takes them. */
export const REPORT_FIELDS: EnrichFieldDefinitionType[] = REPORT_PLAN.fields.map(({ name, displayName, description, type, examples }) => ({
  name,
  displayName,
  description,
  type,
  examples,
}));

/** The label shown for a field name. */
export const FIELD_LABELS: Record<string, string> = Object.fromEntries(REPORT_PLAN.fields.map((f) => [f.name, f.displayName]));
