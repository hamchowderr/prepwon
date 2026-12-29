import { KEEP_KEYS, KEEP_QUESTIONS } from "@prepwon/domain";
import type { AuditCost, AuditFinding, AuditPage, AuditStage, PageLook, PriceLine, ProspectBlocks } from "@prepwon/domain";
import type { PublicAudit } from "@/lib/audit";
import type { ProspectPage, PublicFollowUp } from "@/lib/follow-up";

/**
 * Every amount of content the two pages an owner gets can hold: each list at each length the server
 * allows, each part on and off, short words and long ones. A new part of either page is added here.
 */

const SHORT = "Yours works.";
const LONG = "Yours brings in enough people already. The gap is what happens after they get in touch, when the crew is out and nobody in the office is free to pick up the phone. Most of them try the next name on the list within the hour, and the ones who leave a message have often booked somebody else by the time you call them back in the evening.";
/** The most that comes back where the draft is asked for a few words. */
const WORDY = "Calling everyone back from the truck at the end of the day, then writing the same details down a second time in the office";
const many = <T>(n: number, make: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => make(i));

const LOOK: PageLook = { logo: null, brand: "#004f5e", hot: "#ffb84d", contactName: "Alex Morgan", contactEmail: "alex@agency.example" };
const UNIT = { one: "job", many: "jobs", per: "week" } as const;
const JOBS = ["Missed-Call Text Back", "Online Booking", "Review Requests", "Quote Follow-Up", "Voice Agent", "Call Tracking", "Speed To Lead", "Winback Texts"];

/** Short everywhere, long everywhere, or long in the first of a row and short in the rest. */
const words = (long: number) => (i: number) => (long === 1 || (long === 2 && i === 0) ? LONG : SHORT);
const line = (said: (i: number) => string, trial = false) => (i: number): PriceLine => ({
  serviceId: `sv${i}`,
  name: JOBS[i]!,
  price: 1500,
  monthly: i % 2 ? 150 : null,
  does: said(i),
  fixes: "calls that go to voicemail",
  ...(trial && i === 0 && { trial: { price: 500, days: 14, works: "It answers nine calls in ten and books at least three visits", after: "Keep it at the full price, or we switch it off" } }),
});

/** How much each part of the follow-up page holds. Zero leaves it out. */
export type PlanAmounts = Record<
  "goal" | "capacity" | "empty" | "leak" | "count" | "example" | "gap" | "waiting" | "compare" | "tryIt" | "people" | "leftOut" | "proof" | "lines" | "trial" | "second" | "keeps" | "questions" | "steps" | "accepted" | "long",
  number
>;
export const PLAN_LIMITS: { [K in keyof PlanAmounts]: number[] } = {
  goal: [0, 1],
  capacity: [0, 1],
  empty: [0, 1, 6, 48, 60],
  leak: [0, 1],
  count: [0, 3, 20, 48],
  example: [0, 1],
  gap: [0, 1, 2],
  waiting: [0, 1],
  compare: [0, 1, 2, 3],
  tryIt: [0, 1, 2, 3],
  people: [0, 1, 2, 3],
  leftOut: [0, 1, 2, 3],
  proof: [0, 1],
  lines: [0, 1, 2, 3, 4, 5, 8],
  trial: [0, 1],
  second: [0, 1, 2, 5],
  keeps: [0, 1, 2, 3, 4],
  questions: [0, 1, 2, 5],
  steps: [0, 1, 2, 4],
  accepted: [0, 1],
  long: [0, 1, 2],
};

export function planPage(a: PlanAmounts): PublicFollowUp {
  const said = words(a.long);
  const lines = many(a.lines, line(said, a.trial > 0));
  const capacity = a.capacity ? { room: 80, empty: a.empty, worth: 450, unit: UNIT } : undefined;
  const compare = [
    { id: "a", name: "Calls That Become Jobs", theirs: 0.3, usual: 0.42, top: null, better: "higher", standing: "behind", who: "Trade businesses using one job-management system", year: 2022 },
    { id: "b", name: "Leave With The Next Visit Booked", theirs: 0.75, usual: 0.76, top: 0.92, better: "higher", standing: "usual", who: "Businesses using one booking system", year: 2026 },
    { id: "c", name: "No-Shows", theirs: 0.08, usual: 0.15, top: 0.04, better: "lower", standing: "ahead", who: "Businesses using one booking system", year: 2026 },
  ] as const;
  const demos: NonNullable<ProspectBlocks["tryIt"]> = [
    { serviceId: "sv0", service: JOBS[0]!, kind: "text", message: "Sorry we missed your call. Would you like us to set up a time?", replies: ["Yes, please", "Not right now"], answer: "Great, we will text you two times that work." },
    { serviceId: "sv1", service: JOBS[1]!, kind: "booking", what: "Free roof inspection" },
  ];
  const people = [
    { role: "owner", scene: "phone", who: "You" },
    { role: "office", scene: "pile", who: "Your Office Manager" },
    { role: "crew", scene: "gaps", who: "Both Crews" },
  ] as const;
  const blocks: ProspectBlocks = {
    ...(a.goal && { goal: { quote: a.long ? LONG : "I want both crews full by spring" } }),
    ...(capacity && { capacity }),
    ...(a.leak && { leak: { quote: a.long ? LONG : "half the people who call get voicemail", share: 0.5, what: "call while the crew is on a roof and never ring back", count: a.count || null, unit: UNIT } }),
    ...(a.example && { example: { quote: a.long ? LONG : "Last Tuesday. We only found out two days later." } }),
    ...(a.waiting && { waiting: { stage: "reached", enquiries: 10, per: "day", before: [], lost: 0.5, after: [{ stage: "closed", share: 0.25 }], sale: 480, days: 5, amount: { day: 600, week: 3000, month: 13000 } } }),
    // One demo is a text or a booking; three stands for the booking alone.
    ...(a.tryIt && { tryIt: a.tryIt === 3 ? [demos[1]!] : demos.slice(0, a.tryIt) }),
    ...(a.compare && { compare: compare.slice(0, a.compare) }),
    ...(a.people && { people: people.slice(0, a.people).map((p, i) => ({ ...p, stops: said(i) === LONG ? WORDY : "Chasing people by hand", starts: said(i) === LONG ? WORDY : "Seeing who needs you today" })) }),
    ...(a.leftOut && { leftOut: many(a.leftOut, (i) => ({ name: ["A New Website", "More Ads", "A New Phone System"][i]!, why: said(i), picture: (["website", "ads", "phone"] as const)[i]! })) }),
    ...(a.proof && { proof: { business: "Harbor Roofing", did: said(0), result: "31% more booked jobs", own: false, publisher: "One Vendor", url: "https://vendor.example/story" } }),
    ...(a.keeps && { keeps: many(a.keeps, (i) => ({ question: KEEP_QUESTIONS[KEEP_KEYS[i]!], answer: said(i) })) }),
    ...(a.questions && { questions: many(a.questions, (i) => ({ question: `Will it text people ${i + 2} times?`, answer: i ? null : said(i) })) }),
    ...(a.steps && { steps: many(a.steps, (i) => ({ when: i ? null : "Monday", title: "We set it up with you", detail: said(i) })) }),
  };
  const bodies = { gap: a.gap, plan: a.lines ? 1 : 0, next: 1 } as const;
  const page: ProspectPage = {
    version: 1,
    headline: a.long ? "Every call answered, even when both crews are on a roof" : "A Plan For Ridge Roofing",
    intro: "Thanks for your time, Dana. This page is the plan we talked about, with a price for each part.",
    sections: (["gap", "plan", "next"] as const).filter((k) => bodies[k]).map((kind) => ({ kind, heading: kind, body: kind === "gap" && a.gap > 1 ? many(6, () => LONG).join(" ") : said(0) })),
    lines,
    total: null,
    from: "Northline Automation",
    to: { name: "Dana Ortiz", company: "Ridge Roofing Co" },
    blocks,
    ...(a.second && a.lines && { second: { names: ["Start Small", "All At Once"], lines: many(a.second, line(said)), total: null } }),
  };
  const name = a.accepted ? "Dana Ortiz" : null;
  return { page, look: LOOK, acceptedAt: name && "2026-12-29T00:00:00Z", acceptedName: name, payUrl: null, charge: null };
}

/** How much each part of the audit holds. The four stages are how many findings each has. */
export type AuditAmounts = Record<"calls" | "compare" | "list" | AuditStage | "costs" | "notChecked" | "fix" | "fee" | "contact" | "long", number>;
export const AUDIT_LIMITS: { [K in keyof AuditAmounts]: number[] } = {
  calls: [0, 1, 2],
  compare: [0, 1, 2, 3],
  list: [0, 1, 3],
  find: [0, 1, 2, 3, 4, 5],
  reach: [0, 1, 2, 3],
  answer: [0, 1, 2, 3],
  book: [0, 1, 2, 3, 4],
  costs: [0, 1, 2],
  notChecked: [0, 1, 2, 3, 4, 5],
  fix: [0, 1, 2],
  fee: [0, 1],
  contact: [0, 1],
  long: [0, 1],
};

export function auditPage(a: AuditAmounts): PublicAudit {
  const factor = (name: string, low: number, text: string) => ({ name, low, high: low, text, note: "You, on our call", source: null });
  const worth = { rate: factor("Enquiries That Become Customers", 0.3, "30%"), sale: factor("Average Sale", 12000, "$12,000") };
  const cost: AuditCost = { low: 61200, high: 61200, text: "$61,200", sum: "17 × 30% × $12,000 = $61,200 a month", factors: [factor("Missed Calls", 17, "17"), worth.rate, worth.sale] };
  const findings = (["find", "reach", "answer", "book"] as const).flatMap((stage) =>
    many(a[stage], (i): AuditFinding => ({
      id: `${stage}-${i}`,
      stage,
      label: (["confirmed", "assumed", "ask"] as const)[i % 3]!,
      title: i % 2 ? "Quotes That Go Quiet" : "Calls Nobody Got Back To",
      detail: a.long ? LONG : null,
      quote: a.long && i % 2 ? SHORT : null,
      source: { name: "Your phone log", url: null },
      leak: i % 2 === 0,
      cost: stage === "answer" && i < a.costs ? cost : null,
      needs: null,
    })),
  );
  const compare: AuditPage["compare"] = [
    { id: "a", name: "Website Speed On A Phone", unit: "seconds", theirs: 4.1, usual: 2.5, better: "lower", standing: "behind", who: "Google", source: "https://web.dev/articles/lcp" },
    { id: "b", name: "Calls That Become Jobs", unit: "share", theirs: 0.3, usual: 0.42, better: "higher", standing: "behind", who: "Trade businesses", source: "https://vendor.example" },
    { id: "c", name: "No-Shows", unit: "share", theirs: 0.08, usual: 0.15, better: "lower", standing: "ahead", who: "Trade businesses", source: "https://vendor.example" },
  ];
  const stages = { interested: 40, active: 12, past: 25, unsorted: 6 };
  return {
    look: a.contact ? LOOK : null,
    page: {
      version: 1,
      from: "Northline Automation",
      to: { name: "Dana Ortiz", company: a.long ? "Ridge Roofing And Gutters Of The Northern Valley" : "Ridge Roofing Co" },
      calls: a.calls ? { total: 60, missed: 14, period: "week", worth: a.calls > 1 ? worth : null } : null,
      compare: compare.slice(0, a.compare),
      ...(a.list && { list: { people: 83, stages, services: many(a.list - 1, (i) => ({ name: JOBS[i]!, ...stages })) } }),
      findings,
      notChecked: many(a.notChecked, (i) => ({ name: `The Reply Time You Promise ${i + 1}`, looked: a.long ? LONG : "We looked here: the contact page and the home page." })),
      fix: a.fix ? { serviceId: "sv0", name: JOBS[0]!, does: a.long ? LONG : "Texts anyone whose call was missed.", price: 1200, monthly: 150, leak: a.fix > 1 && findings[0] ? { id: findings.find((f) => f.cost)?.id ?? findings[0].id, title: "Calls Nobody Got Back To" } : null } : null,
      fee: a.fee ? { amount: 500, days: 30 } : null,
    },
  };
}

/** The most and the least of everything, every other amount of one part beside both, and a fixed set of mixes. */
export function amounts<A extends Record<string, number>>(limits: { [K in keyof A]: number[] }, mixes: number): A[] {
  const keys = Object.keys(limits) as (keyof A)[];
  const all = (pick: (options: number[], i: number) => number) => Object.fromEntries(keys.map((k, i) => [k, pick(limits[k], i)])) as A;
  const most = all((o) => o.at(-1)!);
  const least = all((o) => o[0]!);
  let seed = 7;
  const next = (n: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  const out = [most, least, ...keys.flatMap((k) => limits[k].flatMap((n) => [{ ...most, [k]: n }, { ...least, [k]: n }])), ...many(mixes, () => all((o) => o[next(o.length)]!))];
  return [...new Map(out.map((a) => [JSON.stringify(a), a])).values()];
}
