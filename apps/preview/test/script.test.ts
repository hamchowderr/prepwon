import { LEVERS, NUMBER_QUESTIONS, REAL_EXAMPLE, TRIED_BEFORE } from '@prepwon/domain';
import { numberedLines } from '@prepwon/server/src/practice/review.ts';
import { expect, it } from 'vitest';

import { BUSINESSES } from '../src/businesses.ts';
import { workday } from '../src/calendar.ts';
import { callScript, findExchanges, LAST_TIME, readLines, TRIED } from '../src/script.ts';

it.each(BUSINESSES.map((b) => [b.company, b] as const))('finds every question again in the call with %s', (_, b) => {
  const lines = callScript(b, 'Alex Morgan');
  const found = findExchanges(numberedLines(lines));
  expect(found.numbers.map((n) => n.lever)).toEqual(LEVERS.filter((l) => b.said[l]));
  for (const n of found.numbers) expect(lines[n.owner]!.text).toBe(b.said[n.lever]!.quote);
  for (const p of b.problems) expect(lines[found.ask(p.ask)!.owner]!.text).toBe(p.answer);
  expect(lines[found.problem!.owner]!.text).toBe(b.problems.at(-1)!.answer);
  expect(lines[found.ask(REAL_EXAMPLE.ask)!.owner]!.text).toBe(LAST_TIME);
  expect(lines[found.ask(TRIED_BEFORE.ask)!.owner]!.text).toBe(TRIED);
  expect(found.nextStep).not.toBeNull();
  expect(found.pushbacks).toEqual([{ kind: 'think', owner: expect.any(Number), rep: expect.any(Number) }]);
});

it('reads a live call as it is said: the step moves on and the next question is one not asked yet', () => {
  const b = BUSINESSES[0]!;
  const lines = callScript(b, 'Alex Morgan');
  expect(readLines(b, lines, 0, 2).step).toBe(0);
  const half = lines.findIndex((l) => l.text === b.said.leads!.quote) + 1;
  const early = readLines(b, lines, 0, half);
  expect(early.numbers).toEqual([{ lever: 'leads', value: 960, quote: b.said.leads!.quote }]);
  expect(early.askNext!.question).toBe(NUMBER_QUESTIONS.conv);
  const all = readLines(b, lines, half, lines.length);
  expect(all).toMatchObject({ step: 4, gap: { lever: 'conv' }, moneyQuestion: expect.stringContaining('worth to me'), pushbacks: [{ kind: 'think' }], decider: { role: 'business partner' }, afterYes: [{ step: 'contract review', who: 'their lawyer' }], example: LAST_TIME, tried: TRIED });
  expect(all.booked).toBeNull();
  const asked = BUSINESSES.find((x) => x.booked)!;
  const talk = callScript(asked, 'Alex Morgan');
  expect(readLines(asked, talk, 0, talk.length).booked).toBe(asked.booked);
});

it('puts calls on working days', () => {
  const friday = new Date('2026-12-18T20:00:00Z');
  expect(workday(friday, 1, 9).toISOString()).toBe('2026-12-21T17:00:00.000Z');
});
