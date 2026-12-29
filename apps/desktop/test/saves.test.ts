import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { createSaves, type SavesDeps, type SaveState } from '../src/saves.ts';

const EVERY = 10_000;
let folder: string;
let answers: Record<string, SaveState | 'gone' | null>;
const check = vi.fn<SavesDeps['check']>(async (id) => answers[id] ?? null);
const changed = vi.fn();
let run = 1;
const file = () => join(folder, `data${run}`, 'recordings.json');
/** The app starts again with what the last run wrote down, as after a crash. */
function crash() {
  const left = readFileSync(file());
  run++;
  mkdirSync(join(folder, `data${run}`));
  writeFileSync(file(), left);
  return make();
}
const make = () => createSaves({ file: file(), check, changed, everyMs: EVERY });
const written = () => (JSON.parse(readFileSync(file(), 'utf8')) as { id: string }[]).map((r) => r.id);
const pass = (times = 1) => vi.advanceTimersByTimeAsync(times * EVERY);
const states = (saves: ReturnType<typeof make>) => saves.view()?.rows.map((r) => `${r.name}: ${r.state}`);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 29, 17, 30) });
  vi.clearAllMocks();
  folder = mkdtempSync(join(tmpdir(), 'prepwon-saves-'));
  answers = {};
});
afterEach(() => {
  vi.useRealTimers();
  rmSync(folder, { recursive: true, force: true });
});

const RIDGE = { id: 'r1', name: 'Ridge Roofing', bookingId: 'b1' };

it('follows a recording from its end to its notes', async () => {
  const saves = make();
  expect(saves.view()).toBeNull();
  saves.began(RIDGE);
  expect(saves.view()).toBeNull();
  expect(saves.unfinished()).toBe('recording');
  expect(written()).toEqual(['r1']);

  answers.r1 = 'saving';
  saves.over('r1');
  expect(saves.unfinished()).toBe('saving');
  expect(saves.view()).toEqual({
    heading: 'Saving The Recording',
    text: 'Keep Prepwon open until this is done.',
    rows: [{ name: 'Ridge Roofing', detail: 'Today at 5:30 PM', state: 'Saving', bookingId: null }],
    going: true,
  });
  await pass();
  answers.r1 = 'saved';
  await pass();
  expect(saves.unfinished()).toBeNull();
  expect(saves.view()).toMatchObject({ heading: 'Recording Saved', going: true });
  // Nothing is left to lose.
  expect(written()).toEqual([]);
  answers.r1 = 'ready';
  await pass();
  expect(saves.view()).toMatchObject({ heading: 'Your Notes Are Ready', rows: [{ bookingId: 'b1', state: 'Notes Ready' }], going: false });
  const asked = check.mock.calls.length;
  await pass(3);
  expect(check).toHaveBeenCalledTimes(asked);
  saves.close();
  expect(saves.view()).toBeNull();
});

it('goes on after the rep hides it, and comes back only with bad news', async () => {
  const saves = make();
  for (const [id, end] of [['r1', 'ready'], ['r2', 'lost']] as const) {
    saves.began({ ...RIDGE, id, bookingId: id });
    answers[id] = 'saving';
    saves.over(id);
    saves.close();
    expect(saves.view()).toBeNull();
    expect(saves.unfinished()).toBe('saving');
    answers[id] = end;
    await pass();
    expect(saves.unfinished()).toBeNull();
    expect(saves.view()?.heading ?? null).toBe(end === 'lost' ? "A Recording Wasn't Saved" : null);
  }
});

it('shows after a crash what was saved and what was not', async () => {
  const before = make();
  before.began(RIDGE);
  before.over('r1');
  before.began({ id: 'r2', name: 'A New Prospect', bookingId: null });
  before.named('r2', 'Nia Cole', 'b2');
  await pass(2);

  const saves = crash();
  expect(saves.view()).toMatchObject({ heading: 'Prepwon Closed During A Recording' });
  expect(states(saves)).toEqual(['Ridge Roofing: Saving', 'Nia Cole: Saving']);
  // Signed out or offline, it keeps asking, and never gives up.
  await pass(400);
  expect(saves.unfinished()).toBe('saving');
  expect(check.mock.calls.every(([, giveUp]) => !giveUp)).toBe(true);
  answers = { r1: 'ready', r2: 'lost' };
  await pass();
  expect(states(saves)).toEqual(['Ridge Roofing: Notes Ready', 'Nia Cole: Not Saved']);
  // Told again until the rep has seen it.
  expect(written()).toEqual(['r2']);
  saves.close();
  expect(written()).toEqual([]);
});

it('gives up on one that never finishes, after half an hour of answers', async () => {
  check.mockImplementation(async (_id, giveUp) => (giveUp ? 'lost' : 'saving'));
  const saves = make();
  saves.began(RIDGE);
  saves.over('r1');
  await pass(179);
  expect(states(saves)).toEqual(['Ridge Roofing: Saving']);
  await pass(2);
  expect(states(saves)).toEqual(['Ridge Roofing: Not Saved']);
  check.mockImplementation(async (id) => answers[id] ?? null);
});

it('counts the parts of one call as one', async () => {
  const saves = make();
  saves.began(RIDGE);
  answers = { r1: 'saved', r2: 'saving' };
  saves.over('r1');
  await pass();
  saves.began({ ...RIDGE, id: 'r2' });
  saves.over('r2');
  await pass();
  expect(states(saves)).toEqual(['Ridge Roofing: Saving']);
  answers = { r1: 'lost', r2: 'ready' };
  await pass();
  expect(states(saves)).toEqual(['Ridge Roofing: Part Lost, Notes Ready']);
});

it("forgets a recording this rep can't see, and reads a damaged file as nothing left", async () => {
  make().began(RIDGE);
  answers.r1 = 'gone';
  const saves = crash();
  await pass();
  expect(saves.view()).toBeNull();
  expect(written()).toEqual([]);
  writeFileSync(file(), '{"half');
  expect(make().view()).toBeNull();
});

it('stops waiting for notes that take too long', async () => {
  answers.r1 = 'saved';
  const saves = make();
  saves.began(RIDGE);
  saves.over('r1');
  await pass(100);
  expect(check.mock.calls.length).toBeLessThan(70);
  expect(saves.view()!.heading).toBe('Recording Saved');
});
