import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type Server, type ServerResponse } from "node:http";
import { join } from "node:path";
import { openControlDb } from "@prepwon/db";
import { stubAddBot, stubMoveRecording, stubNameRecording, stubRecordBy, stubRemoveCalls } from "./helpers";
import {
  applyExtraction,
  type AuditEvidence,
  auditEvidence,
  type AuditFee,
  auditFindings,
  type AuditInputs,
  type AuditPage,
  auditPage,
  type AuditService,
  type BlockKey,
  blockSources,
  type CallState,
  type Extraction,
  type FollowUpPage,
  forProspect,
  chargeOf,
  agreedPage,
  liftGain,
  newCall,
  confirmedLines,
  heardLast, openingLines, recapLines,
  type OwnOpening,
  NO_AUDIT_INPUTS,
  type Offer,
  type OptionKey,
  type PageLook,
  parseTranscript,
  priceLines,
  betterVersion,
  prospectView,
  type TeamAnswers,
  repView,
  type Report,
  SECTION_HEADINGS,
  type SectionKind,
  type Values,
  withDemosOf,
  type KeepAnswers,
  servicesOn,
  withKeeps,
  withProof,
  besideView,
  exampleFor,
  questionsByHand,
  type PastWork,
} from "@prepwon/domain";

/**
 * A stand-in for the API server's live call routes, built on the same domain
 * functions the server uses. It replays a recorded call one step at a time
 * (POST /__step), takes the team's own answers (POST /__answer), and checks what the web app forwards: the rep's session
 * cookie on rep routes, the link's token on the prospect's. Follow-up pages
 * are kept in memory; the real server's writing and pricing are tested there.
 */
const SITE_LOGO = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="80"><circle cx="40" cy="40" r="28" fill="#fff"/><rect x="84" y="26" width="200" height="28" rx="6" fill="#fff"/></svg>').toString("base64")}`;
/** How every computer recording is doing (POST /__recording?state=). */
let recordingState = "ready";
export const FOLLOW_UP_TOKEN = "follow-up-token-for-tests";
export const SCREEN_TOKEN = "screen-token-for-tests";

/** The before and after the report of the live call prepared. */
export const BETTER = betterVersion({
  business: "Ridge Roofing Co",
  lever: "conv",
  problems: [{ lever: "conv", problem: "Calls during jobs may go to voicemail.", quote: "Leave a message and we will call you back within one business day", source: "https://ridgeroofing.example/contact", ask: "What happens to a call while you are on a roof?", basis: "business" }],
  services: [{ id: "sv1", name: "Missed-Call Text Back", lever: "conv", price: 1500, templateId: "missed-call-text", does: "Texts anyone whose call was missed." }],
});
export const CALL_ID = "call1";
/** A second call with the same prospect, before anyone speaks. */
export const SECOND_CALL_ID = "call2";
/** A call with everything the rep's screen can hold: the gap found, every number said, nine fixes and a long transcript. */
export const FULL_CALL_ID = "call3";
/** A call in an industry with no usual numbers, three of the five said: no fix can be weighed yet. */
export const EARLY_CALL_ID = "call4";

const ESTIMATES: Values = { leads: 600, conv: 0.2, tx: 1.2, sale: 9000, margin: 0.3 };
const OFFERS: Offer[] = [
  { id: "sv1", name: "Missed-Call Text Back", lever: "conv", price: 1500, value: (v) => liftGain(v, "conv", 0.1) },
  { id: "sv4", name: "Admin Automation", lever: "margin", price: 2500, value: (v) => liftGain(v, "margin", 0.1) },
  { id: "sv2", name: "Review Requests", lever: "leads", price: 900, value: (v) => liftGain(v, "leads", 0.04) },
];

const MORE_OFFERS: Offer[] = (
  [
    ["Speed To Lead", "conv", 2500, 300, 0.12],
    ["After-Hours Voice Agent", "conv", 3000, 600, 0.1],
    ["Online Booking", "conv", 1200, 0, 0.06],
    ["Old Lead Reactivation", "leads", 1800, 150, 0.08],
    ["Quote Follow-Up", "sale", 1500, 120, 0.05],
    ["Yearly Plan Renewals", "tx", 2000, 200, 0.07],
  ] as const
).map(([name, lever, price, monthly, lift], i) => ({ id: `more${i}`, name, lever, price, ...(monthly && { monthly }), value: (v) => liftGain(v, lever, lift) }));

export const AUDIT_TOKEN = "audit-token-for-tests";
const AUDIT_SERVICES: AuditService[] = [
  { id: "sv1", name: "Missed-Call Text Back", lever: "leads", templateId: "missed-call-text", price: 1500, does: "Texts anyone whose call was missed, with a link to book." },
  { id: "sv2", name: "Review Requests", lever: "leads", templateId: "review-requests", price: 900, does: "Asks every happy customer for a review." },
  { id: "sv3", name: "Online Booking", lever: "conv", templateId: "online-booking", price: null, does: "Lets a visitor pick a time." },
];
const RIDGE = "https://ridgeroofing.example";
/** What the audit is made from: a broken link, a slow page, a missing ranking and one thing only the rep may see. */
const AUDIT_REPORT = {
  industry: "Roofing",
  facts: [
    { field: "site_links", label: "", source: `${RIDGE}/book`, quote: null, value: ["Checked 3 links", `"Book A Visit" goes to ${RIDGE}/book and is dead (answered 404)`, `"Contact" goes to ${RIDGE}/contact and works (answered 200)`, `"Get A Quote" goes to ${RIDGE}/quote and gave no answer (gave no answer within 10 seconds)`] },
    { field: "site_speed", label: "", source: "https://pagespeed.web.dev/analysis", quote: "performance score 41 of 100; main content shows at 5.2 s", value: ["Google PageSpeed Insights, mobile test: performance score 41 of 100; main content shows at 5.2 s"] },
    { field: "search_rankings", label: "", source: "https://dataforseo.com", quote: "1 of 2 services rank", value: ["1 of 2 services rank", `Roof Repair: position 4 for "roof repair boise" (${RIDGE}/repair)`, "Gutters: no ranking found"] },
    { field: "rating", label: "", source: `${RIDGE}/reviews`, quote: "4.6 from 212 reviews", value: "4.6 from 212 reviews, rising" },
    { field: "how_customers_buy", label: "", source: `${RIDGE}/contact`, quote: "We answer within two business days", value: "A contact form and a phone number" },
  ],
  openQuestions: [{ field: "reply_speed", label: "", question: "Rep only: how fast do they reply?", checked: "The contact page and the home page" }],
  problems: [{ lever: "conv", problem: "Quotes may go out as one price with no choices.", quote: "We will send you a single, honest price", source: `${RIDGE}/quotes`, ask: "Rep only: what does a quote look like?", basis: "business" }],
  fixes: [],
  notes: ["Rep only: a note"],
} as unknown as Report;
const AUDIT_CALL: CallState = {
  ...newCall(),
  transcript: [{ speaker: "Dana Ortiz", text: "Maybe three in ten turn into a job. A full roof is around twelve thousand.", at: 40, rep: false }],
  said: { conv: { value: 0.3, quote: "Maybe three in ten turn into a job", at: 40 }, sale: { value: 12000, quote: "A full roof is around twelve thousand", at: 44 } },
};

type Step = { lines: { speaker: string; text: string; rep: boolean }[]; extraction: Extraction };

/** The recorded call: the prospect gives their leads, then the gap, then the rest. */
const REPLAY: Step[] = [
  {
    lines: [
      { speaker: "Sam Rivera", text: "How many people reach out to you in a month?", rep: true },
      { speaker: "Dana Ortiz", text: "About fifty a month, so six hundred a year.", rep: false },
      { speaker: "Dana Ortiz", text: "We miss a lot of calls.", rep: false },
    ],
    extraction: {
      numbers: [{ lever: "leads", value: 50, per: "month", quote: "About fifty a month" }],
      checks: [],
      goal: { amount: 250000, why: "Hire a second crew next spring" },
      gap: null,
      moneyQuestion: null,
      pushbacks: [],
      problem: "We miss a lot of calls",
      step: 2,
      askNext: { question: "When you're on a roof and the phone rings, what happens to that call?", reason: "She gets 600 enquiries a year; find where they slip.", alternates: ["Who answers the phone after five?"] },
    },
  },
  {
    lines: [{ speaker: "Dana Ortiz", text: "Last Tuesday a lady rang about a leak, and when we called at six she had booked someone else.", rep: false }],
    extraction: {
      numbers: [],
      checks: [],
      goal: null,
      gap: { lever: "conv", evidence: "Calls during jobs go to voicemail and few call back." },
      moneyQuestion: null,
      pushbacks: [],
      example: "Last Tuesday a lady rang about a leak, and when we called at six she had booked someone else",
      step: 2,
      askNext: { question: "How many of those calls go to voicemail?", reason: "Put a number on the gap.", alternates: [] },
    },
  },
  {
    lines: [{ speaker: "Dana Ortiz", text: "We paid an answering service last year, and they got the addresses wrong.", rep: false }],
    extraction: {
      numbers: [],
      checks: [],
      goal: null,
      gap: null,
      moneyQuestion: null,
      pushbacks: [],
      tried: "We paid an answering service last year, and they got the addresses wrong",
      step: 2,
      askNext: { question: "How many of those calls go to voicemail?", reason: "Put a number on the gap.", alternates: [] },
    },
  },
  {
    lines: [
      { speaker: "Dana Ortiz", text: "Honestly most go to voicemail, and maybe one in ten of those call back.", rep: false },
      { speaker: "Dana Ortiz", text: "We get back to about half, and one in four of those buys. A roof is about twelve grand. Nothing texts them, but they all go in our CRM. Fixing it is an eight.", rep: false },
    ],
    extraction: {
      numbers: [
        { lever: "conv", value: 0.15, quote: "we close maybe fifteen percent" },
        { lever: "reached", value: 0.5, quote: "We get back to about half" },
        { lever: "closed", value: 0.25, quote: "one in four of those buys" },
        { lever: "showed", value: 0.8, quote: "eighty percent of them show" },
        { lever: "sale", value: 12000, quote: "A roof is about twelve grand" },
        { lever: "urgency", value: 8, quote: "Fixing it is an eight" },
      ],
      checks: [
        { check: "fast", yes: false, quote: "Nothing texts them" },
        { check: "logs", yes: true, quote: "they all go in our CRM" },
      ],
      goal: null,
      gap: { lever: "conv", evidence: "Calls during jobs go to voicemail and few call back." },
      moneyQuestion: "What would fixing that be worth?",
      pushbacks: [],
      step: 3,
      askNext: { question: "If every missed call got a text in a minute, how many would book?", reason: "The gap is confirmed; weigh the fix.", alternates: [] },
    },
  },
  {
    lines: [{ speaker: "Dana Ortiz", text: "We look after about eighty roofs on a yearly plan. Nine in ten renew. The crews can do five roofs a week and two of those are open. A roof is about nine grand. Two people spend ten hours a week each typing quotes, at thirty dollars an hour. My brother decides with me. Our lawyer reads the contract first. A friend told me to book.", rep: false }],
    extraction: {
      numbers: [
        { lever: "existing", value: 80, quote: "about eighty roofs on a yearly plan" },
        { lever: "stay", value: 0.9, quote: "Nine in ten renew" },
        { lever: "room", value: 5, quote: "five roofs a week" },
        { lever: "empty", value: 2, quote: "two of those are open" },
        { lever: "worth", value: 9000, quote: "A roof is about nine grand" },
        { lever: "people", value: 2, quote: "Two people" },
        { lever: "hours", value: 10, quote: "ten hours a week each" },
        { lever: "hourly", value: 30, quote: "thirty dollars an hour" },
      ],
      checks: [],
      goal: null,
      gap: null,
      moneyQuestion: null,
      pushbacks: [],
      decider: { role: "brother", quote: "My brother decides with me" },
      booked: "A friend told me to book",
      afterYes: [{ step: "contract review", who: "their lawyer", quote: "Our lawyer reads the contract first" }],
      step: 3,
      askNext: { question: "What would it take to get the rest to renew?", reason: "She has a base of plans to keep.", alternates: [] },
    },
  },
  {
    lines: [{ speaker: "Dana Ortiz", text: "Yes, start with the missed calls. After crew and materials we keep thirty cents on the dollar.", rep: false }],
    extraction: { numbers: [{ lever: "margin", value: 0.3, quote: "we keep thirty cents on the dollar" }], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], fix: "Yes, start with the missed calls", step: 3, askNext: { question: "When could we start?", reason: "The fix is agreed.", alternates: [] } },
  },
  {
    lines: [{ speaker: "Dana Ortiz", text: "Probably a seven. I want to know the crews will use it.", rep: false }],
    extraction: { numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], rating: { score: 7, quote: "Probably a seven" }, missing: "I want to know the crews will use it", step: 3, askNext: { question: "When could we start?", reason: "The fix is agreed.", alternates: [] } },
  },
  {
    lines: [
      { speaker: "Sam Rivera", text: "Setting it up is fifteen hundred. Shall we start?", rep: true },
      { speaker: "Dana Ortiz", text: "Let me think about it.", rep: false },
    ],
    extraction: {
      numbers: [],
      checks: [],
      goal: null,
      gap: null,
      moneyQuestion: null,
      pushbacks: [{ kind: "think", quote: "Let me think about it" }],
      price: "Setting it up is fifteen hundred",
      step: 4,
      askNext: { question: "Can we go through the plan on Thursday?", reason: "Agree what happens next.", alternates: [] },
    },
  },
  {
    lines: [
      { speaker: "Sam Rivera", text: "Of course. What do you want to think over?", rep: true },
      { speaker: "Dana Ortiz", text: "I just need some time with it.", rep: false },
    ],
    extraction: { numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], vague: "I just need some time with it", step: 4, askNext: { question: "Can we go through the plan on Thursday?", reason: "Agree what happens next.", alternates: [] } },
  },
  {
    lines: [{ speaker: "Dana Ortiz", text: "I have to get back on the roof soon.", rep: false }],
    extraction: { numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], step: 4, askNext: { question: "What would you want to see first?", reason: "Keep it going.", alternates: [] } },
  },
];

/** The trial of the Voice Agent; `seedPastCall` gives the company the same one when asked. */
export const STUB_TRIAL = { price: 200, days: 14, works: "It answers nine calls in ten", after: "Keep it at the full price, or we switch it off" };

const STUB_SERVICES = [
  { id: "sv1", name: "Missed-Call Text Back", price: 1500, monthly: 197, does: "Every caller you miss gets a text with your booking link within a minute.", runningNote: "Texts, billed to you by the phone company", runningLimit: 40 },
  { id: "sv2", name: "Review Requests", price: 900, does: "A review request goes out the evening a job is done." },
  { id: "sv3", name: "Online Booking", price: null, does: "Visitors pick an open time without waiting for a call back." },
  { id: "sv4", name: "Voice Agent", price: 3000, monthly: 600, does: "Answers the calls you cannot take.", trial: STUB_TRIAL },
];

const STUB_FOUND = [
  { name: "Missed-Call Text Back", does: "Texts anyone whose call was missed.", lever: "leads", source: "https://agency.example/services" },
  { name: "Website Design", does: "Builds a new website.", lever: "conv", source: "https://agency.example/services" },
  { name: "Reporting", does: "Shows every lead in one place.", lever: "margin", source: "https://agency.example/services" },
];

const STUB_DRAFT = { website: "https://agency.example", summary: "We build booking and follow-up systems.", audience: "Owners of local service companies.", services: STUB_FOUND };

/** Application passwords the stand-in WordPress site accepts, each with its id. */
const sitePasswords = new Map<string, string>();

function fluentCrmSite(host: string, method: string, path: string, authorization = ""): [number, unknown] {
  const at = `https://${host}`;
  if (path === "/") {
    const endpoints = { authorization: `${at}/wp-admin/authorize-application.php` };
    return [200, { url: at, home: at, namespaces: ["wp/v2", ...(host.startsWith("crm.") ? ["fluent-crm/v2"] : [])], authentication: { "application-passwords": { endpoints } } }];
  }
  const used = Buffer.from(authorization.replace("Basic ", ""), "base64").toString().split(":")[1] ?? "";
  if (!sitePasswords.has(used)) return [401, { code: "rest_forbidden" }];
  const own = "/wp/v2/users/me/application-passwords";
  if (path === `${own}/introspect`) return [200, { uuid: sitePasswords.get(used) }];
  if (path === own && method === "POST") {
    const password = `kept-${sitePasswords.size}-${Date.now()}`;
    sitePasswords.set(password, `id-${password}`);
    return [201, { password }];
  }
  if (method === "DELETE") {
    sitePasswords.delete(path.split("/").pop()!.replace("id-", ""));
    return [200, { deleted: true }];
  }
  return [200, path.startsWith("/fluent-crm/v2/custom-fields") ? { fields: [] } : { subscribers: { data: [] } }];
}

type StubFollowUp = {
  status: "draft" | "published";
  page: FollowUpPage;
  opens: number;
  lastOpenedAt: string | null;
  acceptedAt: string | null;
  paidAt?: string | null;
  acceptedName: string | null;
  pay: { url: string; source: "rep" | "stripe"; linkId: string | null; amount: number | null; monthly: number | null } | null;
  email: { subject: string; body: string; writtenAt: string; to: string | null } | null;
};

function draftPage(): FollowUpPage {
  return {
    version: 1,
    headline: "Every call answered, even on a roof",
    intro: "Thanks for your time today, Dana.",
    sections: (["goal", "gap", "plan", "next"] as SectionKind[]).map((kind) => ({ kind, heading: SECTION_HEADINGS[kind], body: `About ${kind}.` })),
    ...priceLines(["sv1"], STUB_SERVICES),
    from: "Deals Agency",
    to: { name: "Dana Ortiz", company: "Ridge Roofing Co" },
    blocks: {
      goal: { quote: "I want both crews full by spring", source: "Call 03:12: “I want both crews full by spring”" },
      capacity: { room: 20, empty: 6, worth: 450, unit: { one: "job", many: "jobs", per: "week" }, source: "Call 09:48: “six of the twenty sit open”" },
      leak: { quote: "half the people who call get voicemail", share: 0.5, what: "call while the crew is on a roof and never ring back", count: 7, unit: { one: "job", many: "jobs", per: "week" }, source: "Call 11:02: “half the people who call get voicemail”" },
      example: { quote: "Last Tuesday a lady rang about a leak, and when we called at six she had booked someone else", source: "Call 11:20" },
      waiting: { stage: "reached", enquiries: 10, per: "day", before: [], lost: 0.5, after: [{ stage: "closed", share: 0.25 }], sale: 480, days: 5, amount: { day: 600, week: 3000, month: 13000 }, source: "Call 11:02: “ten calls a day”" },
      compare: [
        { id: "calls-booked", name: "Calls That Become Jobs", theirs: 0.3, usual: 0.42, top: null, better: "higher", standing: "behind", who: "Trade businesses using one job-management system", year: 2022, source: "Call 12:10" },
        { id: "rebooked", name: "Leave With The Next Visit Booked", theirs: 0.75, usual: 0.76, top: 0.92, better: "higher", standing: "usual", who: "Businesses using one booking system", year: 2026, source: "Call 13:40" },
      ],
      tryIt: [
        { serviceId: "sv1", service: "Missed-Call Text Back", kind: "text", message: "Sorry we missed your call. We can come and look at the roof this week. Would one of these work?", replies: null, answer: "You are set. Reply here any time to change it.", source: "Written for Missed-Call Text Back" },
        { serviceId: "sv3", service: "Online Booking", kind: "booking", what: "Free roof inspection", source: "Written for Online Booking" },
      ],
      people: [
        { role: "owner", scene: "phone", who: "You", stops: "Calling strangers back at night", starts: "Reading one list of booked estimates", source: "Call 14:05" },
        { role: "office", scene: "pile", who: "Your Office Manager", stops: "Chasing voicemail between invoices", starts: "Calling only the few who need a person", source: "Call 14:40" },
        { role: "crew", scene: "gaps", who: "Both Crews", stops: "Standing by when a job falls through", starts: "Knowing the night before that the day is full", source: "Call 15:20" },
      ],
      leftOut: [
        { name: "More Ads", picture: "ads", why: "More calls do not help until the ones you already get are answered.", source: "What puts owners in this industry off: Paying for leads" },
        { name: "A New Phone System", picture: "phone", why: "Yours works. The gap is what happens after the ring.", source: "Call 18:00" },
      ],
      questions: [
        { question: "Will it text people twice?", answer: "No. One text for each missed call, and they can stop them with one word.", source: "Call 21:40" },
        { question: "Does it work with our calendar?", answer: null, source: "Left open in the call notes" },
      ],
      steps: [
        { when: "Monday", title: "We set it up with you", detail: "You read and approve every text before one goes out.", source: "Agreed on the call" },
        { when: null, title: "Then it goes live", detail: "The next part starts once this one is working.", source: "Agreed on the call" },
      ],
    },
  };
}

/** The sub-accounts the stand-in's GoHighLevel agency has. */
const SUB_ACCOUNTS = [
  { id: "SubAccountNorth00001", name: "North Office (Roofing, HVAC)" },
  { id: "SubAccountSouth00002", name: "South Office" },
];

export function startApiStub(appUrl: string): Promise<{ url: string; close: () => Promise<void> }> {
  let answers: TeamAnswers = {};
  const beforeCall: CallState = newCall({ repName: "Sam Rivera", prospect: "Dana Ortiz", unit: { one: "roof", many: "roofs", per: "week" }, likely: [{ kind: "crm", why: "They already use Jobber, and may say a tool they have does it." }], better: BETTER, opening: openingLines().filter((l) => l.key !== "booked"), confirmed: confirmedLines({ ticked: ["booked", "invite"], notes: { booked: "Two leaks went unanswered last week" }, enquiries: null }) });
  let state = beforeCall;
  let step = 0;
  const listeners = new Set<ServerResponse>();
  const repJson = () => {
    const rep = repView(state, OFFERS, ESTIMATES, 14, step === REPLAY.length ? 5 : step === 5 ? 14 : 20, answers, 30);
    return { ...rep, beside: besideView(rep, questionsByHand(state, null)), source: "booking", screenUrl: `${appUrl}/screen/org/${CALL_ID}?token=${SCREEN_TOKEN}` };
  };
  const views = new Map<ServerResponse, () => unknown>();
  const push = () => {
    for (const res of listeners) res.write(`data: ${JSON.stringify(views.get(res)!())}\n\n`);
  };

  const stubEmail = (org: string, bookingId: string, page: FollowUpPage) => {
    const first = page.to.name.split(" ")[0];
    return {
      subject: `${page.headline}, ${first}`,
      body: `Hi ${first},\n\nThanks for your time today. Here is the plan:\n\n${appUrl}/f/${org}/${bookingId}?token=${FOLLOW_UP_TOKEN}\n\nSam`,
      writtenAt: new Date().toISOString(),
      to: "dana@ridgeroofing.example",
    };
  };
  // By organisation and booking: tests running side by side each have a bk1.
  const followUps = new Map<string, StubFollowUp>();
  const payments = (org: string) => accounts.some((a) => a.user === `${org}:payments`);
  /** A live page's Stripe link, named after what it charges. */
  const stripeLink = (org: string, f: StubFollowUp) => {
    if (f.status !== "published" || f.pay?.source === "rep" || !payments(org)) return;
    const { once, monthly } = chargeOf(f.page);
    f.pay = { url: `https://buy.stripe.example/${once}-${monthly}`, source: "stripe", linkId: "plink", amount: once, monthly: monthly || null };
  };
  /** A page with the agency's answers as they are now, until it is accepted. */
  const followUpOf = (key: string) => {
    const f = followUps.get(key);
    if (f?.page.blocks && !f.acceptedAt) {
      const org = key.split("/")[0]!;
      const example = exampleOf(org);
      f.page = { ...f.page, blocks: withProof(withKeeps(f.page.blocks, keeps.get(org) ?? {}), example?.own || f.page.addExample ? example : null) };
    }
    return f;
  };
  const forRep = (org: string, bookingId: string) => {
    const f = followUpOf(`${org}/${bookingId}`);
    return {
      followUp: f ? { bookingId, publishedAt: null, ...f } : null,
      url: f ? `${appUrl}/f/${org}/${bookingId}?token=${FOLLOW_UP_TOKEN}` : null,
      stripe: payments(org) ? "connected" : "not-connected",
      sources: f?.page.blocks ? blockSources(withDemosOf(f.page.blocks, servicesOn(f.page))) : [],
      example: f?.page.blocks && !f.acceptedAt ? exampleOf(org) : null,
    };
  };

  const chats = new Map<string, { platform: string; label: string; createdAt: string }[]>();
  const chatCodes = new Map<string, string>();
  // Reps' calendars: the sign-in page is this stub's own, standing in for Google's.
  const calendars = new Map<string, { id: string; userId: string; mine: boolean; platform: string; email: string; status: string }[]>();
  // Composio's connected accounts, for the CRM and payment sign-ins.
  const held = new Map<string, { user: string; config: string }>();
  let accounts: { id: string; user: string; config: string; since: string }[] = [];
  // Skipped meetings per calendar: "event:<id>" or "series:<id>".
  const skips = new Map<string, Set<string>>();
  // The rep's sales-call marks per calendar, by event id.
  const companies = new Map<string, Record<string, unknown>>();
  const companyReads = new Map<string, number>();
  const salesMarks = new Map<string, Map<string, { sales: boolean; bot: boolean }>>();
  const calendarEvents = (calendarId: string) => {
    // Counted from the top of this hour, so no meeting runs past midnight and shows on two days, whatever time the tests run.
    const hour = Math.floor(Date.now() / 3_600_000);
    const at = (h: number) => new Date((hour + h) * 3_600_000).toISOString();
    const skipped = skips.get(calendarId) ?? new Set<string>();
    const withSkip = (ev: { id: string; seriesId: string | null; decision: { record: boolean; reason?: string }; bot: string | null }) => {
      const scope = skipped.has(`event:${ev.id}`) ? "event" : ev.seriesId && skipped.has(`series:${ev.seriesId}`) ? "series" : null;
      const mark = salesMarks.get(calendarId)?.get(ev.id) ?? null;
      // The server's guess: a one-off meeting with outside guests (the stub's meetings each have one company).
      const happens = ev.decision.record || ev.decision.reason === "no_link";
      const guess = happens && !ev.seriesId;
      const salesCall = happens && (mark?.sales ?? guess);
      const sales = { salesMark: mark?.sales ?? null, salesCall };
      // Only a sales call gets a bot, unless the rep asked for one.
      if (ev.decision.record && !salesCall && !mark?.bot) ev = { ...ev, decision: { record: false, reason: "not_sales" }, bot: null };
      return scope ? { ...ev, ...sales, skipped: scope, decision: { record: false, reason: "skipped" }, bot: null, salesCall: false } : { ...ev, ...sales, skipped: null };
    };
    return [
      { id: "ev1", title: "Intro call · Ridge Roofing", startAt: at(26), endAt: at(26.5), meetingUrl: "https://meet.google.com/abc-defg-hij", guests: [{ email: "dana@ridgeroofing.example", name: "Dana Ortiz" }], decision: { record: true }, bot: "scheduled", seriesId: null },
      { id: "ev2", title: "Team standup", startAt: at(27), endAt: at(27.5), meetingUrl: "https://zoom.us/j/123", guests: [], decision: { record: false, reason: "internal_only" }, bot: null, seriesId: null },
      { id: "ev3", title: "Weekly coaching", startAt: at(50), endAt: at(51), meetingUrl: "https://zoom.us/j/456", guests: [{ email: "coach@coaching.example", name: null }], decision: { record: true }, bot: "scheduled", seriesId: "coach" },
      { id: "ev4", title: "Phone call · Cool Air", startAt: at(74), endAt: at(74.5), meetingUrl: null, guests: [{ email: "pat@coolair.example", name: "Pat Lee" }], decision: { record: false, reason: "no_link" }, bot: null, seriesId: null },
    ].map(withSkip);
  };

  const looks = new Map<string, PageLook>();
  const fees = new Map<string, AuditFee | null>();
  const keeps = new Map<string, KeepAnswers>();
  const openings = new Map<string, OwnOpening>();
  const pastWork = new Map<string, PastWork[]>();
  const exampleOf = (org: string) => exampleFor("Roofing", pastWork.get(org) ?? []);
  const audits = new Map<string, { evidence: AuditEvidence; inputs: AuditInputs; live: AuditPage | null; publishedAt: string | null }>();
  const auditNow = (key: string) => {
    const a = audits.get(key)!;
    return auditPage(a.evidence, a.inputs, { from: "Deals Agency", to: { name: "Dana Ortiz", company: "Ridge Roofing Co" }, services: AUDIT_SERVICES, fee: fees.get(key.split("/")[0]!) ?? null });
  };
  const given = new Map<string, unknown>();
  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://stub");
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    const body = await new Promise<string>((r) => {
      let b = "";
      req.on("data", (c) => (b += c));
      req.on("end", () => r(b));
    });
    // Gravatar knows Dana, and nobody has a site icon.
    if (url.pathname.startsWith("/avatar/") || url.pathname === "/favicons") {
      if (!url.pathname.endsWith(createHash("sha256").update("dana@ridgeroofing.example").digest("hex"))) return send(404, {});
      res.writeHead(200, { "content-type": "image/png" });
      return res.end(readFileSync(join(import.meta.dirname, "guest.png")));
    }
    if (url.pathname === "/__answer") {
      answers = JSON.parse(body) as TeamAnswers;
      push();
      return send(200, answers);
    }
    if (url.pathname === "/__recording") {
      recordingState = url.searchParams.get("state")!;
      return send(200, {});
    }
    if (url.pathname === "/__step") {
      const s = REPLAY[step++];
      if (!s) return send(409, { error: "done" });
      // The last lines come once the pushback's question has left the screen.
      const at = state.transcript.length * 5 + (step === REPLAY.length ? 120 : 0);
      state = { ...state, transcript: [...state.transcript, ...s.lines.map((l, i) => ({ ...l, at: at + i * 5 }))] };
      state = applyExtraction(state, s.extraction, state.transcript.length);
      push();
      return send(200, { step });
    }
    if (url.pathname === "/__calendar-signin") {
      res.writeHead(302, { location: `${appUrl}/app/calendar/finish?state=${url.searchParams.get("org") ?? ""}&code=ok` });
      return res.end();
    }
    if (url.pathname === "/calendar/oauth/finish" && req.method === "POST") {
      calendars.set((JSON.parse(body) as { state: string }).state, [{ id: `cal_${Date.now()}`, userId: "rep", mine: true, platform: "google_calendar", email: "rep@agency.example", status: "connected" }]);
      return send(200, { connected: true });
    }
    // Composio: list, sign in (this stub's own page, which comes straight back) and disconnect.
    if (url.pathname === "/__composio-signin") {
      const q = (k: string) => url.searchParams.get(k) ?? "";
      // Held until the app says who came back, as Composio does for a project with a verifier address.
      const session = `sess_${held.size}_${Date.now()}`;
      held.set(session, { user: q("user"), config: q("config") });
      res.writeHead(302, { location: `${appUrl}/app/connections/verify?session_uri=${session}` });
      return res.end();
    }
    const composio = url.pathname.match(/^\/api\/v3(?:\.\d+)?\/connected_accounts(?:\/([^/]+))?$/);
    if (composio) {
      if (req.method === "POST" && composio[1] === "complete_auth") {
        const b = JSON.parse(body) as { session_uri: string; user_id: string };
        const waiting = held.get(b.session_uri);
        held.delete(b.session_uri);
        if (waiting?.user !== b.user_id) return send(400, { error: { message: "mismatch", code: 1, slug: "mismatch", status: 400 } });
        const id = `ca_${accounts.length}_${Date.now()}`;
        accounts.push({ id, ...waiting, since: new Date().toISOString() });
        return send(200, { connected_account_id: id, toolkit_slug: waiting.config.slice(3) });
      }
      if (req.method === "POST") {
        const b = JSON.parse(body) as { auth_config_id: string; user_id: string; callback_url: string };
        const q = new URLSearchParams({ user: b.user_id, config: b.auth_config_id, callback: b.callback_url });
        return send(201, { link_token: "lk", connected_account_id: "ca_new", expires_at: new Date(Date.now() + 600_000).toISOString(), redirect_url: `http://${req.headers.host}/__composio-signin?${q}` });
      }
      if (req.method === "DELETE") {
        accounts = accounts.filter((a) => a.id !== composio[1]);
        return send(200, { success: true });
      }
      const wanted = (k: string) => url.searchParams.getAll(k).flatMap((v) => v.split(","));
      const items = accounts
        .filter((a) => wanted("user_ids").includes(a.user) && wanted("auth_config_ids").includes(a.config))
        .map((a) => ({
          id: a.id,
          user_id: a.user,
          status: "ACTIVE",
          status_reason: null,
          created_at: a.since,
          updated_at: a.since,
          is_disabled: false,
          test_request_endpoint: "",
          data: {},
          params: {},
          toolkit: { slug: a.config.slice(3) },
          auth_config: { id: a.config, auth_scheme: "OAUTH2", is_composio_managed: true, is_disabled: false },
        }));
      return send(200, { items, next_cursor: null, total_pages: 1 });
    }
    // A company's own WordPress site (e2e/fake-site-fetch.ts): crm.* runs FluentCRM, anything else is WordPress without it.
    const site = url.pathname.match(/^\/__site\/([^/]+)\/wp-json(\/.*)$/);
    if (site) return send(...fluentCrmSite(site[1]!, req.method ?? "GET", site[2]!, req.headers.authorization));
    // What approving Prepwon on the site does: a password that works. DELETE: the site drops every one it had.
    if (url.pathname === "/__site-passwords") {
      const password = url.searchParams.get("password");
      if (req.method === "DELETE") sitePasswords.clear();
      else if (password) sitePasswords.set(password, `id-${password}`);
      return send(200, { kinds: [...sitePasswords.keys()].map((k) => k.split("-")[0]) });
    }
    // GoHighLevel through Composio: an agency with several sub-accounts answers nothing until one is named.
    if (/^\/api\/v3(?:\.\d+)?\/tools\/execute\/proxy$/.test(url.pathname)) {
      const b = JSON.parse(body) as { endpoint: string; body?: { locationId?: string } };
      if (b.endpoint.endsWith("/oauth/locationToken")) return send(200, { status: 201, data: { access_token: `for-${b.body?.locationId}` } });
      return send(200, { status: 200, data: { location: { companyId: "agency" } } });
    }
    if (/^\/api\/v3(?:\.\d+)?\/tools\/execute\/HIGHLEVEL_LOCATION_LOCATIONS_GET_LOCATION$/.test(url.pathname)) {
      const b = JSON.parse(body) as { custom_connection_data?: { val: { extra_token_data: { locationId: string } } } };
      const on = SUB_ACCOUNTS.find((l) => l.id === b.custom_connection_data?.val.extra_token_data.locationId);
      const names = SUB_ACCOUNTS.map((l) => `${l.id} (${l.name})`).join(", ");
      const error = `This is a HighLevel agency connection. This agency has several installed sub-accounts: ${names}. Set the Agency Location ID field on this connected account to choose the sub-account to use.`;
      return send(200, on ? { data: { location: on }, error: null, successful: true, log_id: "l" } : { data: {}, error, successful: false, log_id: "l" });
    }
    if (/^\/api\/v3(?:\.\d+)?\/tools\/HIGHLEVEL_LOCATION_/.test(url.pathname)) {
      const slug = url.pathname.split("/").pop()!;
      const version = "20261216_00";
      return send(200, {
        slug, name: slug, description: "", human_description: "", version, available_versions: [version], tags: [], scopes: [], no_auth: false, is_deprecated: false,
        input_parameters: { type: "object", properties: {} }, output_parameters: { type: "object", properties: {} },
        toolkit: { slug: "highlevel_location", name: "HighLevel Location", logo: "" },
        deprecated: { available_versions: [version], displayName: slug, is_deprecated: false, toolkit: { logo: "" }, version },
      });
    }
    const salesPath = url.pathname.match(/^\/orgs\/([^/]+)\/calendars\/([^/]+)\/events\/([^/]+)\/sales$/);
    if (salesPath && req.method === "POST") {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      const [, orgId, calendarId, eventId] = salesPath as unknown as [string, string, string, string];
      if (!(calendars.get(orgId) ?? []).some((c) => c.id === calendarId)) return send(404, { error: "not_found" });
      if (!calendarEvents(calendarId).some((e) => e.id === eventId)) return send(404, { error: "not_found" });
      const { sales = null, bot = false } = JSON.parse(body || "{}") as { sales?: boolean | null; bot?: boolean };
      const marks = salesMarks.get(calendarId) ?? new Map<string, { sales: boolean; bot: boolean }>();
      if (sales === null) marks.delete(eventId);
      else marks.set(eventId, { sales, bot });
      salesMarks.set(calendarId, marks);
      return send(200, { ok: true });
    }
    const skip = url.pathname.match(/^\/orgs\/([^/]+)\/calendars\/([^/]+)\/events\/([^/]+)\/skip$/);
    if (skip) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      const [, orgId, calendarId, eventId] = skip as unknown as [string, string, string, string];
      if (!(calendars.get(orgId) ?? []).some((c) => c.id === calendarId)) return send(404, { error: "not_found" });
      const ev = calendarEvents(calendarId).find((e) => e.id === eventId);
      const scope = (JSON.parse(body || "{}") as { scope?: string }).scope;
      const key = scope === "series" ? (ev?.seriesId ? `series:${ev.seriesId}` : null) : scope === "event" && ev ? `event:${ev.id}` : null;
      if (!key) return send(404, { error: "not_found" });
      const set = skips.get(calendarId) ?? new Set<string>();
      if (req.method === "POST") set.add(key);
      else set.delete(key);
      skips.set(calendarId, set);
      return send(200, { ok: true });
    }
    // Adding a bot writes the call's row, as the server does. A call with no link gets none.
    const bot = url.pathname.match(/^\/orgs\/([^/]+)\/bookings\/([^/]+)\/bot$/);
    if (bot && req.method === "POST") {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      return send(...(await stubAddBot(bot[1]!, bot[2]!)));
    }
    const recordBy = url.pathname.match(/^\/orgs\/([^/]+)\/bookings\/([^/]+)\/record-by$/);
    if (recordBy && req.method === "POST") {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      return send(...(await stubRecordBy(recordBy[1]!, recordBy[2]!, (JSON.parse(body) as { by: "bot" | "computer" | "none" }).by)));
    }
    const move = url.pathname.match(/^\/orgs\/([^/]+)\/bookings\/([^/]+)\/move-recording$/);
    if (move && req.method === "POST") {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      const { to } = JSON.parse(body) as { to: string };
      if (to === "cl1") return send(409, { error: "refused", message: "That call already has its own notes. Pick another call." });
      await stubMoveRecording(move[1]!, move[2]!, to);
      return send(200, { left: ["The old note about this call is still on Dana Ortiz in your CRM. Remove it there."] });
    }
    const recordings = url.pathname.match(/^\/orgs\/([^/]+)\/recordings(?:\/([^/]+)\/(name|check))?$/);
    if (recordings && req.method === "POST") {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      const asked = JSON.parse(body) as { bookingId?: string; name?: string };
      if (recordings[3] === "check") return send(200, { state: recordingState });
      if (recordings[2]) return send(200, { bookingId: await stubNameRecording(recordings[1]!, asked.name!) });
      if (asked.bookingId) await stubRecordBy(recordings[1]!, asked.bookingId, "computer");
      return send(200, { callId: CALL_ID, uploadToken: `token-${asked.bookingId ?? "new"}` });
    }
    const removed = url.pathname.match(/^\/orgs\/([^/]+)\/bookings\/remove$/);
    if (removed && req.method === "POST") {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      await stubRemoveCalls(removed[1]!, JSON.parse(body));
      return send(200, { ok: true });
    }
    const cal = url.pathname.match(/^\/orgs\/([^/]+)\/calendars(?:\/([^/]+)(?:\/(events))?)?$/);
    if (cal) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      const [, orgId, seg, sub] = cal as unknown as [string, string, string | undefined, string | undefined];
      const list = calendars.get(orgId) ?? [];
      if (!seg && req.method === "GET") return send(200, { platforms: ["google_calendar", "microsoft_outlook"], calendars: list });
      if (seg === "connect" && req.method === "POST") return send(200, { url: `http://${req.headers.host}/__calendar-signin?org=${orgId}` });
      if (!list.some((c) => c.id === seg)) return send(404, { error: "not_found" });
      if (sub === "events") return send(200, { events: calendarEvents(seg!) });
      if (req.method === "DELETE") {
        calendars.set(orgId, list.filter((c) => c.id !== seg));
        res.writeHead(204);
        return res.end();
      }
      return send(405, { error: "method_not_allowed" });
    }
    // Chat apps for notices: Slack's and Discord's sign-ins are this stub's own pages; Telegram gives a code the bot (POST /__chat-start) redeems.
    const signIn = url.pathname.match(/^\/__(slack|discord)-signin$/)?.[1];
    if (signIn) {
      res.writeHead(302, { location: `${appUrl}/app/connections/${signIn}/finish?state=${url.searchParams.get("org") ?? ""}&code=ok` });
      return res.end();
    }
    const finished = url.pathname.match(/^\/notices\/(slack|discord)\/finish$/)?.[1];
    if (finished && req.method === "POST") {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      const { state: orgId } = JSON.parse(body) as { state: string };
      chats.set(orgId, [...(chats.get(orgId) ?? []).filter((c) => c.platform !== finished), { platform: finished, label: finished === "slack" ? "Agency Workspace" : "Sam", createdAt: new Date().toISOString() }]);
      return send(200, { result: "connected" });
    }
    if (url.pathname === "/__chat-start") {
      const orgId = [...chatCodes.entries()].find(([code]) => code === url.searchParams.get("code"))?.[1];
      if (!orgId) return send(404, { error: "unknown_code" });
      chatCodes.delete(url.searchParams.get("code")!);
      chats.set(orgId, [...(chats.get(orgId) ?? []), { platform: "telegram", label: "Sam", createdAt: new Date().toISOString() }]);
      return send(200, { ok: true });
    }
    const chat = url.pathname.match(/^\/orgs\/([^/]+)\/notice-channels(?:\/(slack|teams|telegram|discord)(\/connect)?)?$/);
    if (chat) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      const [, orgId, platform, connect] = chat as unknown as [string, string, string | undefined, string | undefined];
      const list = chats.get(orgId) ?? [];
      if (!platform && req.method === "GET") return send(200, { platforms: ["slack", "teams", "telegram", "discord"], channels: list });
      if (platform && connect && req.method === "POST") {
        if (platform === "slack" || platform === "discord") return send(200, { kind: "redirect", url: `http://${req.headers.host}/__${platform}-signin?org=${orgId}` });
        if (platform !== "telegram") return send(503, { error: "unavailable" });
        const code = `TG${String(Date.now()).slice(-6)}`;
        chatCodes.set(code, orgId);
        return send(200, { kind: "code", code, url: `https://t.me/prepwon_test_bot?start=${code}` });
      }
      if (platform && !connect && req.method === "DELETE") {
        if (!list.some((c) => c.platform === platform)) return send(404, { error: "not_found" });
        chats.set(orgId, list.filter((c) => c.platform !== platform));
        res.writeHead(204);
        return res.end();
      }
      return send(405, { error: "method_not_allowed" });
    }
    // A website read before its company is set up: one cannot be read, one is still being read when first asked.
    if (url.pathname === "/company/research") {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      const site = req.method === "POST" ? (JSON.parse(body) as { website: string }).website : url.searchParams.get("website")!;
      if (site === "unreadable.example") return send(202, { status: "failed", draft: null });
      if (site === "guided.example" && req.method === "POST") return send(202, { status: "reading", draft: null });
      return send(200, { status: "ready", draft: { name: "Guided Automation", ...STUB_DRAFT } });
    }
    // What the company sells, drafted from its website. The first read fails, as a site that is down for a moment does.
    const company = url.pathname.match(/^\/orgs\/([^/]+)\/company(?:\/(draft|approve))?$/);
    if (company) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      const [, orgId, action] = company as unknown as [string, string, string | undefined];
      const profile = companies.get(orgId);
      if (action === "draft") {
        if (body.includes('"found"')) {
          const kept = { ...profile, draft: STUB_DRAFT, draftedAt: new Date().toISOString() };
          companies.set(orgId, kept);
          return send(201, kept);
        }
        const n = (companyReads.get(orgId) ?? 0) + 1;
        companyReads.set(orgId, n);
        await new Promise((r) => setTimeout(r, 400));
        if (n === 1) return send(502, { error: "draft_failed" });
        const next = { ...profile, draft: STUB_DRAFT, draftedAt: new Date().toISOString() };
        companies.set(orgId, next);
        return send(201, next);
      }
      if (!action && req.method === "GET") return send(200, profile ?? { website: null, draft: null, approved: null });
      if (!profile) return send(404, { error: "not_found" });
      const next = action === "approve" ? { ...profile, approved: profile.draft, approvedAt: new Date().toISOString() } : { ...profile, draft: { ...(profile.draft as object), ...(JSON.parse(body) as object) } };
      companies.set(orgId, next);
      return send(200, next);
    }
    // This month's use: reports are used up, the notetaker is half used, the AI allowance has no cap.
    const look = url.pathname.match(/^\/orgs\/([^/]+)\/company\/look(\/read)?$/);
    if (look) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      // The agency's own website: a white logo with no background, and two colours.
      if (look[2]) return send(200, { logo: SITE_LOGO, brand: "#1d4ed8", hot: "#facc15" });
      if (req.method === "PUT") looks.set(look[1]!, JSON.parse(body) as PageLook);
      return send(200, { look: looks.get(look[1]!) ?? null });
    }
    const again = url.pathname.match(/^\/orgs\/([^/]+)\/bookings\/([^/]+)\/report$/);
    if (again && req.method === "POST") {
      const website = body && (JSON.parse(body) as { website?: string }).website;
      if (website && !website.endsWith("ridgeroofing.example")) return send(400, { error: "invalid", message: "There is no website at that address. Check the spelling." });
      const data = process.env.PREPWON_E2E_DATA!;
      const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
      try {
        const db = await control.openOrgDb(again[1]!);
        if (website) await db.execute({ sql: "UPDATE bookings SET prospect_website = ? WHERE id = ?", args: [`https://${website}`, again[2]!] });
        await db.execute({ sql: "UPDATE reports SET status = 'researching', run = json_object('was', status), updated_at = ? WHERE booking_id = ?", args: [new Date().toISOString(), again[2]!] });
      } finally {
        control.close();
      }
      return send(202, { status: "researching" });
    }
    const usage = url.pathname.match(/^\/orgs\/([^/]+)\/usage$/);
    if (usage && req.method === "GET") {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      return send(200, {
        month: "2026-12",
        resetsOn: "January 1",
        items: [
          { kind: "bot_minutes", used: 300, limit: 600 },
          { kind: "research_runs", used: 50, limit: 50 },
          { kind: "model_tokens", used: 1_250_000, limit: null },
        ],
      });
    }
    if (/^\/orgs\/[^/]+\/bookings\/[^/]+\/practice$/.test(url.pathname)) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      if (req.method === "GET") return send(200, { ready: true, audio: true });
      return send(201, { id: `pc_${Date.now()}`, serverUrl: "wss://livekit.example", token: "practice-token" });
    }
    // Practice with no booking: the server makes the owner up and answers who they are.
    if (/^\/orgs\/[^/]+\/practice$/.test(url.pathname)) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      if (req.method === "GET") return send(200, { ready: true, audio: true });
      const { industry, manner } = JSON.parse(body) as { industry?: string; manner?: string };
      if (industry !== "dental" || manner !== "burned") return send(400, { error: "invalid" });
      return send(201, { id: `pc_${Date.now()}`, serverUrl: "wss://livekit.example", token: "practice-token", owner: { name: "Robin Example", business: "Example Dental" } });
    }
    // A call's sound: ten seconds of silence that begin two seconds into the call.
    if (url.pathname === "/silence.wav") {
      const pcm = Buffer.alloc(8000 * 10, 128);
      const head = Buffer.alloc(44);
      head.write("RIFF", 0);
      head.writeUInt32LE(36 + pcm.length, 4);
      head.write("WAVEfmt ", 8);
      head.writeUInt32LE(16, 16);
      head.writeUInt16LE(1, 20);
      head.writeUInt16LE(1, 22);
      head.writeUInt32LE(8000, 24);
      head.writeUInt32LE(8000, 28);
      head.writeUInt16LE(1, 32);
      head.writeUInt16LE(8, 34);
      head.write("data", 36);
      head.writeUInt32LE(pcm.length, 40);
      const file = Buffer.concat([head, pcm]);
      const range = req.headers.range?.match(/bytes=(\d+)-(\d*)/);
      const from = Number(range?.[1] ?? 0);
      const to = range?.[2] ? Number(range[2]) : file.length - 1;
      res.writeHead(range ? 206 : 200, { "content-type": "audio/wav", "accept-ranges": "bytes", "content-length": to - from + 1, ...(range && { "content-range": `bytes ${from}-${to}/${file.length}` }) });
      return void res.end(file.subarray(from, to + 1));
    }
    // A real call's recording, from its start.
    if (/^\/orgs\/[^/]+\/bookings\/[^/]+\/recording$/.test(url.pathname)) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      if (req.method === "DELETE") return send(204, null);
      return send(200, { state: "ready", url: `http://${req.headers.host}/silence.wav`, offset: 0 });
    }
    const heard = url.pathname.match(/^\/orgs\/[^/]+\/practice\/([^/]+)\/audio$/);
    if (heard) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      if (req.method === "DELETE") return send(204, null);
      if (heard[1] === "pc-failed") return send(200, { state: "failed" });
      return send(200, { state: "ready", url: `http://${req.headers.host}/silence.wav`, offset: 2 });
    }
    if (/^\/orgs\/[^/]+\/practice\/[^/]+\/review$/.test(url.pathname) && req.method === "POST") {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      return send(202, { ok: true });
    }
    // Run Report Again: the real server marks the report researching and runs the booking again.
    if (req.method === "POST" && /^\/orgs\/[^/]+\/bookings\/[^/]+\/report$/.test(url.pathname)) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      return send(202, { status: "researching" });
    }
    // A recording's words. The file is read as text here: "noise" stands for one that is not audio.
    if (req.method === "POST" && /^\/orgs\/[^/]+\/bookings\/[^/]+\/audio$/.test(url.pathname)) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      if (body === "noise") return send(200, { error: "unreadable", message: "That file could not be read. Use an MP3, M4A, WAV or MP4 file of the call." });
      return send(200, { transcript: "Speaker 1 0:00\nThanks for your time, Dana.\nSpeaker 2 0:04\nHalf our calls go to voicemail." });
    }
    // Typed notes or a transcript: the real server marks the call's notes as being written, then drafts the page from them.
    const typed = url.pathname.match(/^\/orgs\/([^/]+)\/bookings\/([^/]+)\/notes$/);
    if (req.method === "POST" && typed) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      const [, org, bookingId] = typed as unknown as [string, string, string];
      const data = process.env.PREPWON_E2E_DATA!;
      const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
      try {
        const at = new Date().toISOString();
        const given = JSON.parse(body) as { text?: string; transcript?: string; reps?: string[] };
        const lines = given.transcript ? parseTranscript(given.transcript).map((t) => ({ ...t, rep: given.reps!.includes(t.speaker) })) : null;
        await (await control.openOrgDb(org)).execute({
          sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, typed, lines, created_at, updated_at) VALUES (?, 'booking', ?, '', 'writing', ?, ?, ?, ?)",
          args: [`typed-${bookingId}`, bookingId, given.text ?? null, lines && JSON.stringify(lines), at, at],
        });
      } finally {
        control.close();
      }
      return send(202, { status: "writing" });
    }
    const fu = url.pathname.match(/^\/orgs\/([^/]+)\/follow-ups\/([^/]+)(?:\/(draft|publish|email|paid|unpaid))?$/);
    if (fu) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      const [, org, bookingId, action] = fu as unknown as [string, string, string, string | undefined];
      const f = followUps.get(`${org}/${bookingId}`);
      if (req.method === "GET") return send(200, forRep(org, bookingId));
      if (action === "draft") {
        followUps.set(`${org}/${bookingId}`, { status: "draft", page: draftPage(), opens: 0, lastOpenedAt: null, acceptedAt: null, acceptedName: null, pay: null, email: stubEmail(org, bookingId, draftPage()) });
        return send(201, forRep(org, bookingId));
      }
      if (!f) return send(404, { error: "not_found" });
      if (action === "publish") f.status = "published";
      else if (action === "paid" || action === "unpaid") f.paidAt = action === "paid" ? new Date().toISOString() : null;
      else if (action === "email") {
        f.email = stubEmail(org, bookingId, f.page);
        return send(201, forRep(org, bookingId));
      }
      else {
        const edit = JSON.parse(body) as {
          headline: string;
          intro: string;
          sections: { kind: SectionKind; body: string }[];
          serviceIds: string[];
          trialIds?: string[];
          addExample?: boolean;
          second?: { names: [string, string]; serviceIds: string[]; trialIds: string[]; payUrl: string } | null;
          payUrl?: string;
          hidden?: BlockKey[];
          email?: { subject: string; body: string };
        };
        if (edit.payUrl !== undefined && edit.payUrl && !edit.payUrl.startsWith("https://"))
          return send(400, { error: "invalid", message: "The pay link must start with https://" });
        if (edit.payUrl !== undefined) f.pay = edit.payUrl ? { url: edit.payUrl, source: "rep", linkId: null, amount: null, monthly: null } : null;
        f.page = {
          ...f.page,
          headline: edit.headline,
          intro: edit.intro,
          sections: edit.sections.map((x) => ({ ...x, heading: SECTION_HEADINGS[x.kind] })),
          monthly: undefined,
          ...priceLines(edit.serviceIds, STUB_SERVICES, { trialIds: edit.trialIds }),
          hidden: edit.hidden,
          addExample: edit.addExample,
          second: edit.second ? { names: edit.second.names, ...priceLines(edit.second.serviceIds, STUB_SERVICES, { trialIds: edit.second.trialIds }), ...(edit.second.payUrl && { payUrl: edit.second.payUrl }) } : undefined,
        };
        if (edit.email && f.email) f.email = { ...f.email, ...edit.email };
      }
      stripeLink(org, f);
      return send(200, forRep(org, bookingId));
    }
    const fee = url.pathname.match(/^\/orgs\/([^/]+)\/company\/audit-fee$/);
    if (fee) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      if (req.method === "PUT") fees.set(fee[1]!, (JSON.parse(body) as { fee: AuditFee | null }).fee);
      return send(200, { fee: fees.get(fee[1]!) ?? null });
    }
    const kept = url.pathname.match(/^\/orgs\/([^/]+)\/company\/keeps$/);
    if (kept) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      if (req.method === "PUT") keeps.set(kept[1]!, (JSON.parse(body) as { answers: KeepAnswers }).answers);
      return send(200, { answers: keeps.get(kept[1]!) ?? {} });
    }
    const opened = url.pathname.match(/^\/orgs\/([^/]+)\/company\/opening$/);
    if (opened) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      if (req.method === "PUT") openings.set(opened[1]!, (JSON.parse(body) as { lines: OwnOpening }).lines);
      return send(200, { lines: openings.get(opened[1]!) ?? {} });
    }
    const done = url.pathname.match(/^\/orgs\/([^/]+)\/company\/past-work$/);
    if (done) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      if (req.method === "PUT") pastWork.set(done[1]!, (JSON.parse(body) as { work: PastWork[] }).work);
      return send(200, { work: pastWork.get(done[1]!) ?? [] });
    }
    const au = url.pathname.match(/^\/orgs\/([^/]+)\/audits\/([^/]+)(?:\/(make|publish))?$/);
    if (au) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
      const key = `${au[1]}/${au[2]}`;
      if (au[3] === "make") audits.set(key, { inputs: NO_AUDIT_INPUTS, live: null, publishedAt: null, ...audits.get(key), evidence: auditEvidence(AUDIT_REPORT, AUDIT_CALL) });
      const a = audits.get(key);
      if (!a) return req.method === "GET" ? send(200, { audit: null, url: null }) : send(404, { error: "not_found" });
      if (req.method === "PUT") a.inputs = JSON.parse(body) as AuditInputs;
      if (au[3] === "publish") Object.assign(a, { live: auditNow(key), publishedAt: a.publishedAt ?? new Date().toISOString() });
      const page = auditNow(key);
      return send(200, {
        audit: { inputs: a.inputs, page, findings: auditFindings(a.evidence, a.inputs).findings, heard: { rate: a.evidence.rate, sale: a.evidence.sale }, publishedAt: a.publishedAt, changed: !!a.live && JSON.stringify(a.live) !== JSON.stringify(page) },
        url: `${appUrl}/a/${key}?token=${AUDIT_TOKEN}`,
      });
    }
    // An owner's page handed over whole by a test, served in place of a made one.
    if (url.pathname === "/__owner-page") {
      given.set(url.searchParams.get("path")!, JSON.parse(body));
      return send(200, {});
    }
    if (given.has(url.pathname)) return send(200, given.get(url.pathname));
    const audited = url.pathname.match(/^\/audit\/([^/]+\/[^/]+)$/);
    if (audited) {
      const a = audits.get(audited[1]!);
      if (url.searchParams.get("token") !== AUDIT_TOKEN || !a) return send(404, { error: "not_found" });
      const draft = (!a.live || url.searchParams.get("draft") === "1") && /better-auth/.test(req.headers.cookie ?? "");
      const page = draft ? auditNow(audited[1]!) : a.live;
      return page ? send(200, { page, look: looks.get(audited[1]!.split("/")[0]!) ?? null }) : send(404, { error: "not_found" });
    }
    const pub = url.pathname.match(/^\/follow-up\/([^/]+\/[^/]+)(\/accept)?$/);
    if (pub) {
      const f = followUpOf(pub[1]!);
      if (url.searchParams.get("token") !== FOLLOW_UP_TOKEN || !f) return send(404, { error: "not_found" });
      if (f.status !== "published" && (pub[2] || !/better-auth/.test(req.headers.cookie ?? ""))) return send(404, { error: "not_found" });
      if (pub[2]) {
        f.acceptedAt ??= new Date().toISOString();
        const { name, ...choice } = JSON.parse(body) as { name: string; serviceIds?: string[]; option?: OptionKey };
        const kept = agreedPage(f.page, choice);
        if (!f.acceptedName && !kept) return send(400, { error: "invalid", message: "Keep at least one part of the plan to accept it" });
        if (!f.acceptedName && kept) {
          const own = choice.option === "second" ? f.page.second?.payUrl : undefined;
          if (choice.option === "second") f.pay = own ? { url: own, source: "rep", linkId: null, amount: null, monthly: null } : null;
          f.page = kept;
        }
        f.acceptedName ??= name;
        stripeLink(pub[1]!.split("/")[0]!, f);
      } else if (url.searchParams.get("preview") !== "1" && !/better-auth/.test(req.headers.cookie ?? "")) {
        f.opens += 1;
        f.lastOpenedAt = new Date().toISOString();
      }
      const { blocks, hidden, ...rest } = f.page;
      return send(200, { look: looks.get(pub[1]!.split("/")[0]!) ?? null, page: { ...rest, ...(blocks && { blocks: forProspect(withDemosOf(blocks, f.page.lines.map((l) => l.serviceId)), hidden) }) }, acceptedAt: f.acceptedAt, acceptedName: f.acceptedName, payUrl: (f.page.offered || f.page.second) && f.pay?.source === "rep" ? null : (f.pay?.url ?? null), charge: f.pay?.source === "stripe" ? chargeOf(f.page) : null });
    }
    const m = url.pathname.match(/^\/orgs\/([^/]+)\/calls\/([^/]+)\/(live|live\/stream|math|better|screen|screen\/stream)$/);
    if (!m) return send(404, { error: "not_found" });
    const callId = m[2]!;
    const action = m[3]!;
    const rep = action === "live" || action === "live/stream" || action === "math" || action === "better";
    if (rep) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
    } else if (url.searchParams.get("token") !== SCREEN_TOKEN) return send(401, { error: "unauthorized" });
    let view: () => unknown = rep ? repJson : () => prospectView(state);
    if (callId === SECOND_CALL_ID && action.startsWith("live")) {
      const last = { problem: { quote: "We miss a lot of calls", at: 30 }, said: { leads: { value: 600, quote: "fifty a month", at: 40 }, sale: { value: 12000, quote: "about twelve grand", at: 50 } }, funnel: { enquiries: { value: 50, per: "month" as const, quote: "fifty a month", at: 40 } } };
      const second = newCall({ repName: "Sam Rivera", prospect: "Dana Ortiz", opening: openingLines(), recap: recapLines(heardLast(last, null, ["Sam sends a plan with prices", "Dana talks it over with her brother"])) });
      view = () => ({ ...repView({ ...second, said: { leads: { ...last.said.leads, at: 0 }, sale: { ...last.said.sale, at: 0 } } }, OFFERS, ESTIMATES), source: "booking", screenUrl: `${appUrl}/screen/org/${SECOND_CALL_ID}?token=${SCREEN_TOKEN}` });
    } else if (callId === FULL_CALL_ID && action.startsWith("live")) {
      // Every step up to the pushback, then small talk until the transcript is full.
      let full = beforeCall;
      for (const s of REPLAY.slice(0, 7)) {
        full = { ...full, transcript: [...full.transcript, ...s.lines.map((l, i) => ({ ...l, at: full.transcript.length * 5 + i * 5 }))] };
        full = applyExtraction(full, s.extraction, full.transcript.length);
      }
      const talk = Array.from({ length: 24 }, (_, i) => ({ speaker: i % 2 ? "Dana Ortiz" : "Sam Rivera", rep: i % 2 === 0, text: i % 2 ? `The office closes at five, and the evening calls wait until the morning. That was week ${i}.` : "And what happens to those calls the next day?", at: 300 + i * 5 }));
      full = { ...full, transcript: [...full.transcript, ...talk] };
      view = () => ({ ...repView(full, [...OFFERS, ...MORE_OFFERS], ESTIMATES, 14, 12, {}, 30), source: "booking", screenUrl: `${appUrl}/screen/org/${FULL_CALL_ID}?token=${SCREEN_TOKEN}` });
    } else if (callId === EARLY_CALL_ID && action.startsWith("live")) {
      const said = { leads: { value: 600, quote: "about fifty a month", at: 5 }, sale: { value: 9000, quote: "nine thousand", at: 10 }, conv: { value: 0.2, quote: "one in five", at: 15 } };
      const transcript = ["Thanks for making the time today.", "Of course. We have been busy.", "How many people ask you for a price each month?", "About fifty a month.", "And how many of those say yes?", "One in five or so.", "What does a roof bring in?", "Nine thousand, give or take."].map((text, i) => ({ speaker: i % 2 ? "Dana Ortiz" : "Sam Rivera", rep: i % 2 === 0, text, at: i * 5 }));
      view = () => ({ ...repView({ ...beforeCall, step: 1, said, transcript, askNext: { question: "How often does the same customer come back in a year?", reason: "Repeat purchases are still an unknown.", alternates: ["Do people who bought a roof from you ever buy again?"] } }, OFFERS, null), source: "booking", screenUrl: `${appUrl}/screen/org/${EARLY_CALL_ID}?token=${SCREEN_TOKEN}` });
    } else if (callId !== CALL_ID) return send(404, { error: "not_found" });
    if (action === "math" || action === "better") {
      state = { ...state, [action === "math" ? "showMath" : "showBetter"]: (JSON.parse(body) as { show: boolean }).show };
      push();
      return send(200, prospectView(state));
    }
    if (!action.endsWith("stream")) return send(200, view());
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    views.set(res, view);
    listeners.add(res);
    res.write(`data: ${JSON.stringify(view())}\n\n`);
    req.on("close", () => {
      listeners.delete(res);
      views.delete(res);
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise<void>((r) => {
            for (const res of listeners) res.end();
            server.close(() => r());
          }),
      });
    });
  });
}
