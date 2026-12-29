import type { Agent } from '@mastra/core/agent';
import { LINK } from '@prepwon/server/src/followup/email.ts';
import type { FollowUpAnswer } from '@prepwon/server/src/followup/draft.ts';
import type { ReportResearch } from '@prepwon/server/src/report/checklist.ts';
import { REAL_EXAMPLE, SERVICE_TEMPLATES } from '@prepwon/domain';

import { type Business, BUSINESSES, businessIn, siteOf } from './businesses.ts';
import { findExchanges, LAST_TIME, TRIED } from './script.ts';

/**
 * Stand-ins for the models. Each gets the real prompt and answers in the real
 * shape from the made-up business the prompt is about, so the code that checks,
 * prices and saves a model's answer runs as it does on the live app.
 */
type Writer = Pick<Agent, 'generate'>;
const writer = (answer: (prompt: string) => unknown): Writer =>
  ({ generate: async (prompt: unknown) => ({ object: answer(String(prompt)) }) }) as unknown as Writer;

const about = (prompt: string): Business => businessIn(prompt) ?? BUSINESSES[0]!;
const first = (b: Business) => b.person.split(' ')[0]!;

export const problemsWriter = writer((prompt) => ({
  problems: about(prompt).problems.map((p) => ({ lever: p.lever, stage: p.stage ?? null, problem: p.problem, quote: p.quote, source: `${siteOf(about(prompt))}${p.page}`, ask: p.ask, usual: null })),
}));

/** Reads practice calls and real calls: both prompts number the lines the same way. */
export const callReader = writer((prompt) => {
  const found = findExchanges(prompt);
  const b = about(prompt);
  // A report puts its main problem first, so each one's place is where the prompt lists it.
  const listed = b.problems.filter((p) => prompt.includes(p.problem)).sort((x, y) => prompt.indexOf(x.problem) - prompt.indexOf(y.problem));
  const problems = listed.flatMap((p, problem) => {
    const e = found.ask(p.ask);
    return e ? [{ problem, ...e }] : [];
  });
  return { numbers: found.numbers, problems, problem: found.problem, example: found.ask(REAL_EXAMPLE.ask), nextStep: found.nextStep, pushbacks: found.pushbacks };
});

export const notesWriter = writer((prompt) => {
  const b = about(prompt);
  const [main, second] = b.problems;
  return {
    summary: `${b.person} runs ${b.company} in ${b.place}. ${main!.problem} ${second!.problem} They asked for a plan with prices and agreed to a second call.`,
    goal: b.goal,
    problems: b.problems.map((p) => p.answer),
    agreed: ['We send a plan with prices before Thursday.', `${first(b)} brings last month's numbers to the next call.`],
    nextSteps: [
      { step: 'Send the follow-up page with prices', owner: 'rep', when: 'today' },
      { step: `Walk ${first(b)} through the plan`, owner: 'rep', when: 'Thursday at two' },
      { step: `Give access to ${b.tools[0]}`, owner: 'prospect', when: null },
    ],
    openQuestions: ['Who on the team would use this every day?', 'When is the slowest week to switch it on?'],
    decider: 'business partner',
    afterYes: [{ step: 'contract review', who: 'their lawyer', quote: 'Our lawyer reads every contract' }],
    example: LAST_TIME,
    booked: b.booked ?? null,
    tried: TRIED,
    answered: [...prompt.matchAll(/^(\d+)[.:)]? (.+)$/gm)].flatMap((m) => {
      const p = b.problems.find((x) => m[2]!.includes(x.ask));
      return p ? [{ question: Number(m[1]), answer: p.answer }] : [];
    }),
  };
});

export const followUpWriter = writer((prompt): FollowUpAnswer => {
  const b = about(prompt);
  const [main] = b.problems;
  const offered = [...prompt.matchAll(/^- id (\S+): ([^.]+)\./gm)].map((m) => ({ id: m[1]!, name: m[2]! }));
  const wanted = b.fixes.map((id) => SERVICE_TEMPLATES.find((t) => t.id === id)!);
  const plan = wanted.flatMap((t) => offered.filter((o) => o.name === t.name).map((o) => ({ ...o, demo: t.demo })));
  const services = plan.length ? plan : offered.slice(0, 2).map((o) => ({ ...o, demo: undefined }));
  const demo = services.find((s) => s.demo === 'text');
  return {
    headline: `A Plan For ${b.company}`,
    intro: `Thanks for your time, ${first(b)}. This page is the plan we talked about, with a price for each part.`,
    goal: b.goal,
    gap: b.problems.map((p) => p.answer).join(' '),
    plan: `We start with ${services[0]?.name ?? 'the first fix'}, because it works on the gap you described. The other parts build on it once it runs.`,
    next: 'Say yes below and we set up a kickoff call this week.',
    services: services.map((s) => ({ id: s.id, fixes: main!.problem.replace(/\.$/, '').toLowerCase() })),
    goalQuote: b.goal,
    leak: null,
    comparisons: [],
    demos: demo ? [{ service: demo.id, kind: 'text', words: `Hi, this is ${b.company}. Sorry we missed you. Would you like us to set up a time?`, replies: ['Yes, please', 'Not right now'], answer: 'Great, we will text you two times that work.' }] : [],
    people: [{ role: 'owner', scene: 'phone', who: 'You', quote: main!.answer, stops: 'Chasing people by hand', starts: 'Seeing who needs you today' }],
    leftOut: [{ name: 'A New Website', picture: 'website', why: 'Yours brings in enough people. The gap is what happens after they get in touch.', putsOff: null, quote: null }],
    questions: [{ question: 'Who on the team would use this every day?', answer: null, quote: null, open: 0 }],
    steps: [{ next: 0, title: 'We send the plan', detail: 'You get this page with prices.' }, { next: 1, title: 'We walk through it', detail: 'Thirty minutes to agree what goes first.' }],
  };
});

export const emailWriter = writer((prompt) => {
  const b = about(prompt);
  return { subject: `Your plan for ${b.company}`, body: `Hi ${first(b)},\n\nThanks for talking today. I put what we covered on one page, with a price for each part.\n\n${LINK}\n\nHave a look before Thursday and tell me what you would change.` };
});

export const laterEmailWriter = writer((prompt) => {
  const b = about(prompt);
  const offered = [...(prompt.split('<services>')[1] ?? '').matchAll(/^(\d+) ([^:]+):/gm)].map((m) => ({ service: Number(m[1]), name: m[2]! }));
  if (offered.length) {
    const next = offered.find((s) => s.name === 'Speed to Lead') ?? offered[0]!;
    return { service: next.service, subject: 'The other thing from our first call', body: `Hi ${first(b)},\n\nOn our first call I asked what happens when someone fills in your form. You said: "${b.problems[1]!.answer}" We have not worked on that yet.\n\n${next.name} is what I would use for it. Do you want to look at it together next week?` };
  }
  const p = b.problems[1]!;
  return { subject: `One thing you said, ${first(b)}`, body: `Hi ${first(b)},\n\nI keep coming back to something you said on our call: "${p.answer.replace(/\.$/, '')}." We never settled who takes care of it.\n\nWould you walk me through the last time it happened?` };
});

/** What the web research would bring back: each field with the page and words it came from. */
export function researchOf(b: Business): ReportResearch {
  const site = siteOf(b);
  const found = (value: string | string[], page: string, quote: string) => ({
    value,
    source: `${site}${page}`,
    corroboration: { evidence: [{ source_url: `${site}${page}`, exact_text: quote }] },
  });
  const [main, second] = b.problems;
  const nth = BUSINESSES.indexOf(b);
  // Most sites are slow on a phone, and every third is not.
  const quick = nth % 3 === 2;
  const seconds = quick ? 2.1 : 3.4 + (nth % 4) * 0.7;
  const speed = `Google PageSpeed Insights, mobile test: performance score ${quick ? 88 : 52 - (nth % 4) * 6} of 100; main content shows at ${seconds.toFixed(1)} s`;
  const town = b.place.split(',')[0]!.toLowerCase();
  const ranked = b.services.slice(0, -1);
  const ranks = `${ranked.length} of ${b.services.length} services rank`;
  const years = 6 + ((nth * 5) % 23);
  const spot = (i: number) => 2 + ((nth + i * 6) % 24);
  const mapLine = (i: number) => (spot(i) > 20 ? 'not in the top 20' : `position ${spot(i)}${spot(i) <= 3 ? ' (in the map pack)' : ''}`);
  const packed = `In the map pack (the top 3 on Maps) for ${b.services.filter((_, i) => spot(i) <= 3).length} of ${b.services.length} services in ${b.place}. An estimate: Google changes the order by where the searcher stands`;
  const enrichments = {
    company_description: found(b.about, '/about', b.about),
    industry: found(b.industry, '/', b.about),
    services: found(b.services, '/services', b.services.join(', ')),
    location: found(b.place, '/contact', `Based in ${b.place}`),
    years_in_business: found([`${years} years in business, since ${2026 - years} (${b.id}.example)`], '/about', `Family run since ${2026 - years}`),
    how_customers_buy: found(b.buying, main!.page, main!.quote),
    clear_next_step: found('One button on the home page', second!.page, second!.quote),
    rating: found(b.rating, '/reviews', b.rating),
    review_themes: found(['Friendly people', 'Hard to reach by phone', 'Good work once it starts'], '/reviews', 'Great work, but it took three calls to get through'),
    owner_replies: found('Replies to about one review in four', '/reviews', 'Thank you for the kind words'),
    tools_used: found(b.tools, '/', b.tools.join(', ')),
    site_links: found(
      [
        'Checked 3 booking and contact links: 2 working, 1 dead',
        `"${b.services[0]}" goes to ${site}/services and works (answered 200)`,
        `"Contact Us" goes to ${site}/contact and works (answered 200)`,
        `"Get A Quote" goes to ${site}/quote and is dead (answered 404)`,
      ],
      '/quote',
      'Get A Quote',
    ),
    site_speed: found([speed], '/', speed),
    search_rankings: found(
      [ranks, ...ranked.map((s, i) => `${s}: position ${4 + ((nth + i * 5) % 14)} for "${s.toLowerCase()} ${town}" (${site}/services)`), `${b.services.at(-1)}: no ranking found`],
      '/services',
      ranks,
    ),
    map_pack: found(
      [packed, ...b.services.map((s, i) => `${s}: ${mapLine(i)}`)],
      '/services',
      packed,
    ),
    lead_tracking: found('Google Analytics on the site; no call or form tracking seen', '/', 'Google Analytics'),
    reviews_on_site: found('Three quotes on the home page', '/', 'What our customers say'),
  };
  return {
    company: { companyName: b.company, domain: `${b.id}.example`, description: b.about },
    enrichments,
    yearsInBusiness: years,
    unknown: [{ field: 'reply_speed', reason: 'When a form comes in, who sees it and how fast do they reply?', checked: 'The contact page and the home page' }],
    siteText: `${b.industry} ${b.about} ${b.services.join(' ')}`,
  } as unknown as ReportResearch;
}
