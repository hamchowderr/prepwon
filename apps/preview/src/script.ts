import { AFTER_YES, type Extraction, type FoundPushback, type Lever, LEVERS, type Line, NUMBER_QUESTIONS, PUSHBACK_KINDS, type PushbackKind, PUSHBACKS, REAL_EXAMPLE, TRIED_BEFORE, WHO_ELSE } from '@prepwon/domain';

import type { Business } from './businesses.ts';

/**
 * One made-up sales call, word for word, and the reading of it. The live page,
 * the recorded calls and the practice calls all speak these lines, so the
 * questions can be found again by their own words instead of by a model.
 */
const OPENING = 'What made you want to talk about this now?';
const SO_WHAT = 'So if that one thing were fixed, would the rest get easier?';
const PARTNER = 'My business partner. We decide on spending together.';
const REVIEW = 'Our lawyer reads every contract, and that takes about a week.';
const WHY_NOW = 'Before we start, what made you book this call?';
/** Told about each business's main problem, so it names no trade. */
export const LAST_TIME = 'Last Tuesday. We only found out two days later, and by then it was too late.';
/** Told about the same problem, so it names no trade either. */
export const TRIED = 'We bought some software for it two years ago. It worked for a month, and then nobody kept it up.';
const NEXT_STEP = 'Can I walk you through a plan with prices on Thursday at two?';

export function callScript(b: Pick<Business, 'person' | 'goal' | 'booked' | 'problems' | 'said'>, rep: string, pushback: PushbackKind = 'think'): Line[] {
  const first = b.person.split(' ')[0]!;
  const turns: [owner: boolean, text: string][] = [
    [false, `Hi ${first}, thanks for making the time today.`],
    [true, 'Happy to. I have about half an hour.'],
    ...(b.booked ? ([[false, WHY_NOW], [true, b.booked]] as [boolean, string][]) : []),
    [false, OPENING],
    [true, b.goal],
    ...LEVERS.flatMap((lever): [boolean, string][] => (b.said[lever] ? [[false, NUMBER_QUESTIONS[lever]], [true, b.said[lever].quote]] : [])),
    ...b.problems.flatMap((p, i): [boolean, string][] => [[false, p.ask], [true, p.answer], ...(i === 0 ? ([[false, REAL_EXAMPLE.ask], [true, LAST_TIME], [false, TRIED_BEFORE.ask], [true, TRIED]] as [boolean, string][]) : [])]),
    [false, SO_WHAT],
    [true, 'It would change my week. What would something like that be worth to me?'],
    [false, 'I can put a price beside each part, so you choose what goes first.'],
    [false, WHO_ELSE.ask],
    [true, PARTNER],
    [false, AFTER_YES.ask],
    [true, REVIEW],
    [true, PUSHBACKS[pushback].says],
    [false, PUSHBACKS[pushback].ask],
    [true, 'I have paid for things that never got used, so I want to be sure of this one.'],
    [false, NEXT_STEP],
    [true, 'Thursday at two works. Send me the invite.'],
  ];
  let at = 0;
  return turns.map(([owner, text]) => {
    const line = { speaker: owner ? b.person : rep, text, at, rep: !owner };
    at += 4 + Math.round(text.split(' ').length / 2.5);
    return line;
  });
}

type Exchange = { rep: number; owner: number };

const pushbackIn = (text: string) => PUSHBACK_KINDS.find((k) => PUSHBACKS[k].says === text);

/** Where each question was asked in a numbered transcript, as the review prompts print it: `12 REP: words`. */
export function findExchanges(prompt: string): { numbers: ({ lever: Lever } & Exchange)[]; problem: Exchange | null; nextStep: Exchange | null; pushbacks: FoundPushback[]; ask(question: string): Exchange | null } {
  const lines = [...prompt.matchAll(/^(\d+) (REP|OWNER): (.*)$/gm)].map((m) => ({ n: Number(m[1]), rep: m[2] === 'REP', text: m[3]! }));
  const ask = (question: string): Exchange | null => {
    const i = lines.findIndex((l) => l.rep && l.text === question);
    const reply = lines[i + 1];
    return i >= 0 && reply && !reply.rep ? { rep: lines[i]!.n, owner: reply.n } : null;
  };
  const before = lines[lines.findIndex((l) => l.text === SO_WHAT) - 2];
  return {
    numbers: LEVERS.flatMap((lever) => {
      const e = ask(NUMBER_QUESTIONS[lever]);
      return e ? [{ lever, ...e }] : [];
    }),
    // The exchange right before the rep sums up is the last problem they asked about.
    problem: before?.rep ? { rep: before.n, owner: before.n + 1 } : null,
    nextStep: ask(NEXT_STEP),
    pushbacks: lines.flatMap((l, i) => {
      const kind = l.rep ? undefined : pushbackIn(l.text);
      return kind ? [{ kind, owner: l.n, rep: lines[i + 1]?.rep ? lines[i + 1]!.n : null }] : [];
    }),
    ask,
  };
}

/** What the live call's reader would take from the newest lines. */
export function readLines(b: Business, lines: Line[], from: number, to: number): Extraction {
  const fresh = lines.slice(from, to);
  const heard = (text: string) => fresh.some((l) => !l.rep && l.text === text);
  const asked = (text: string) => lines.slice(0, to).some((l) => l.rep && l.text === text);
  const [main] = b.problems;
  const open = [...LEVERS.map((l) => NUMBER_QUESTIONS[l]), main!.ask].filter((q) => !asked(q));
  const step = asked(NEXT_STEP) ? 4 : asked(main!.ask) ? 3 : asked(NUMBER_QUESTIONS.leads) ? 2 : asked(OPENING) ? 1 : 0;
  return {
    numbers: LEVERS.flatMap((lever) => {
      const s = b.said[lever];
      return s && heard(s.quote) ? [{ lever, value: s.value, quote: s.quote }] : [];
    }),
    checks: [],
    goal: heard(b.goal) ? { amount: null, why: b.goal } : null,
    gap: heard(main!.answer) ? { lever: main!.lever, evidence: main!.answer } : null,
    moneyQuestion: fresh.find((l) => !l.rep && l.text.includes('worth to me'))?.text ?? null,
    pushbacks: fresh.flatMap((l) => {
      const kind = l.rep ? undefined : pushbackIn(l.text);
      return kind ? [{ kind, quote: l.text }] : [];
    }),
    problem: heard(main!.answer) ? main!.answer : null,
    example: heard(LAST_TIME) ? LAST_TIME : null,
    tried: heard(TRIED) ? TRIED : null,
    decider: heard(PARTNER) ? { role: 'business partner', quote: 'My business partner' } : null,
    afterYes: heard(REVIEW) ? [{ step: 'contract review', who: 'their lawyer', quote: 'Our lawyer reads every contract' }] : [],
    booked: b.booked && heard(b.booked) ? b.booked : null,
    nextStep: fresh.find((l, i) => !l.rep && fresh[i - 1]?.text === NEXT_STEP)?.text ?? null,
    step,
    askNext: { question: open[0] ?? NEXT_STEP, reason: open.length ? 'You do not have this number yet.' : 'You have what you need. Agree the next step.', alternates: open.slice(1, 3) },
  };
}
