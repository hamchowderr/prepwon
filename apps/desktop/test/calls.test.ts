import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type CallDeps, createCalls, NEW_PROSPECT } from '../src/calls.ts';
import type { NextCall } from '../src/menu.ts';

const booked = (bookingId: string, name: string, person: string | null = null): NextCall => ({ bookingId, name, person, startsAt: new Date(new Date().setHours(17, 30, 0, 0)).toISOString(), meetingUrl: null });
const TODAY = [booked('b1', 'Ridge Roofing', 'Dana Ortiz'), booked('b2', 'Priya Raman')];

let watching: boolean;
let choices: ReturnType<CallDeps['choices']>;
let clock: number;
const recall = { mayHear: vi.fn<() => Promise<boolean>>(), prepare: vi.fn<() => Promise<string>>(), record: vi.fn(async (_id: string, _token: string) => {}), stop: vi.fn(async (_id: string) => {}) };
const today = vi.fn<CallDeps['today']>();
const token = vi.fn<CallDeps['token']>();
const recordBy = vi.fn<CallDeps['recordBy']>();
const name = vi.fn<CallDeps['name']>();
const began = vi.fn<CallDeps['began']>();
const over = vi.fn<CallDeps['over']>();

const make = (instead: Partial<CallDeps> = {}) =>
  createCalls({ recall: Promise.resolve(recall), today, token, recordBy, name, began, over, choices: () => choices, now: () => clock, allowed: (app) => app !== 'teams', watching: () => watching, changed: () => {}, againMs: 5, ...instead });
type Calls = ReturnType<typeof make>;

const asked = (calls: Calls) => vi.waitFor(() => expect(calls.view()?.stage).toBe('choosing'));
const quiet = async (calls: Calls) => {
  await new Promise((r) => setTimeout(r, 15));
  expect(calls.view()).toBeNull();
};
async function opened(id = 'm1') {
  const calls = make();
  calls.opened({ id, app: 'meet' });
  await asked(calls);
  return calls;
}
async function recording(pick: string) {
  const calls = await opened();
  calls.pick(pick);
  await calls.record();
  expect(calls.view()).toMatchObject({ stage: 'recording', busy: false, problem: null });
  return calls;
}

beforeEach(() => {
  vi.resetAllMocks();
  watching = true;
  choices = { remindToAsk: false, chatNote: true };
  clock = 0;
  today.mockResolvedValue(TODAY);
  token.mockResolvedValue({ callId: 'live1', uploadToken: 'tok' });
  recordBy.mockResolvedValue(null);
  recall.mayHear.mockResolvedValue(true);
  let sounds = 0;
  recall.prepare.mockImplementation(async () => `sound-${++sounds}`);
  name.mockResolvedValue({ bookingId: 'named' });
});

describe('when a call opens', () => {
  it("asks which of today's calls it is, with none picked", async () => {
    const calls = await opened();
    expect(calls.view()).toEqual({
      key: 'm1',
      stage: 'choosing',
      source: null,
      calls: [{ id: 'b1', name: 'Ridge Roofing', detail: 'Dana Ortiz, Today at 5:30 PM' }, { id: 'b2', name: 'Priya Raman', detail: 'Today at 5:30 PM' }],
      pick: null,
      title: 'A New Prospect',
      who: null,
      chatNote: false,
      noteFailed: false,
      late: null,
      offline: false,
      still: null,
      stopped: null,
      needsName: false,
      canAskAgain: true,
      live: null,
      busy: false,
      problem: null,
    });
    await calls.record();
    await calls.leave('off');
    calls.pick('not-a-call');
    await calls.record();
    expect(token).not.toHaveBeenCalled();
    expect(recordBy).not.toHaveBeenCalled();
  });

  it('asks once per call, however much more Recall says about it', async () => {
    const calls = await opened();
    calls.notSales();
    calls.opened({ id: 'm1', app: 'meet' });
    await quiet(calls);
    // Closed, then another call in the same window.
    calls.closed('m1');
    calls.opened({ id: 'm1', app: 'meet' });
    await asked(calls);
  });

  it('waits to know the app, and leaves alone one the rep did not allow', async () => {
    const calls = make();
    calls.opened({ id: 'm1', app: null });
    calls.opened({ id: 'm2', app: 'teams' });
    await quiet(calls);
    calls.opened({ id: 'm1', app: 'zoom' });
    await asked(calls);
  });

  it('tries again when offline or signed out, until the call closes', async () => {
    today.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('offline'));
    const calls = await opened();
    expect(today).toHaveBeenCalledTimes(3);
    calls.closed('m1');
    await quiet(calls);
    today.mockResolvedValue(null);
    calls.opened({ id: 'm2', app: 'meet' });
    calls.closed('m2');
    const tries = today.mock.calls.length;
    await quiet(calls);
    expect(today).toHaveBeenCalledTimes(tries);
  });

  it('shows nothing while not watching, and asks about a call still open once it is', async () => {
    const calls = await opened();
    watching = false;
    calls.watchingChanged();
    expect(calls.view()).toBeNull();
    calls.opened({ id: 'm2', app: 'meet' });
    await quiet(calls);
    watching = true;
    calls.watchingChanged();
    await asked(calls);
  });
});

describe('recording on this computer', () => {
  it('goes to the picked call, and ends with it', async () => {
    const calls = await recording('b1');
    expect(token).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^[0-9a-f-]{36}$/), 'b1', { chatNote: true, source: undefined });
    expect(recall.record).toHaveBeenCalledExactlyOnceWith('m1', 'tok');
    expect(calls.view()!.title).toBe('Ridge Roofing');
    watching = false;
    calls.watchingChanged();
    expect(calls.view()!.stage).toBe('recording');
    calls.closed('m1');
    calls.ended('m1');
    expect(calls.view()).toBeNull();
  });

  it('stops when the rep says so, and does not ask about that call again', async () => {
    const calls = await recording('b1');
    recall.stop.mockRejectedValueOnce(new Error('busy'));
    await calls.stop();
    expect(calls.view()!.problem).toBe('The recording could not be stopped. Try again.');
    await calls.stop();
    expect(recall.stop.mock.calls).toEqual([['m1'], ['m1']]);
    calls.ended('m1');
    calls.opened({ id: 'm1', app: 'meet' });
    await quiet(calls);
  });

  it('says why it could not start, and asks for the same recording on the next press', async () => {
    const calls = await opened();
    token.mockResolvedValueOnce({ problem: 'Your company used its minutes.' });
    calls.pick('b1');
    await calls.record();
    expect(calls.view()).toMatchObject({ stage: 'choosing', busy: false, problem: 'Your company used its minutes.' });
    recall.record.mockRejectedValueOnce(new Error('no'));
    await calls.record();
    expect(calls.view()!.problem).toBe('The recording could not start. Try again.');
    // Another pick is another recording.
    calls.pick('b2');
    expect(calls.view()!.problem).toBeNull();
    await calls.record();
    const ids = token.mock.calls.map(([id]) => id);
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[0]);
  });

  it('can not start where Recall does not run', async () => {
    const calls = make({ recall: Promise.resolve(null) });
    calls.opened({ id: 'm1', app: 'meet' });
    await asked(calls);
    calls.pick('b1');
    await calls.record();
    expect(calls.view()!.problem).toBe('The recording could not start. Try again.');
    expect(token).not.toHaveBeenCalled();
  });

  it('records nothing when the call closes before it can begin', async () => {
    const calls = await opened();
    token.mockImplementationOnce(async () => {
      calls.closed('m1');
      return { callId: 'live1', uploadToken: 'tok' };
    });
    calls.pick(NEW_PROSPECT);
    await calls.record();
    expect(recall.record).not.toHaveBeenCalled();
    expect(calls.view()).toBeNull();
  });

  it('is over when it ends in the moment it begins', async () => {
    const calls = await opened();
    recall.record.mockImplementationOnce(async () => {
      calls.closed('m1');
      calls.ended('m1');
    });
    calls.pick('b1');
    await calls.record();
    expect(calls.view()).toBeNull();
  });

  it('takes one press at a time', async () => {
    const calls = await opened();
    calls.pick('b1');
    const first = calls.record();
    expect(calls.view()!.busy).toBe(true);
    calls.pick('b2');
    calls.notSales();
    await Promise.all([first, calls.record(), calls.leave('off')]);
    expect(token).toHaveBeenCalledOnce();
    expect(recordBy).not.toHaveBeenCalled();
    expect(calls.view()).toMatchObject({ stage: 'recording', pick: 'b1' });
  });
});

describe('a new prospect', () => {
  it('is recorded with no booking and named after the call', async () => {
    const calls = await recording(NEW_PROSPECT);
    const [id, bookingId] = token.mock.calls[0]!;
    expect(bookingId).toBeUndefined();
    calls.closed('m1');
    calls.ended('m1');
    expect(calls.view()!.stage).toBe('naming');
    name.mockResolvedValueOnce({ problem: 'Check the email.' });
    await calls.name({ name: 'Nia', email: 'x' });
    expect(calls.view()).toMatchObject({ stage: 'naming', problem: 'Check the email.' });
    await calls.name({ name: 'Nia', email: '' });
    expect(name).toHaveBeenLastCalledWith(id, { name: 'Nia', email: '' });
    expect(calls.view()).toBeNull();
  });

  it('can be left without a name', async () => {
    const calls = await recording(NEW_PROSPECT);
    await calls.stop();
    calls.ended('m1');
    // The call itself goes on, unrecorded.
    calls.opened({ id: 'm1', app: 'meet' });
    await new Promise((r) => setTimeout(r, 15));
    expect(calls.view()!.stage).toBe('naming');
    await calls.name(null);
    expect(name).not.toHaveBeenCalled();
    expect(calls.view()).toBeNull();
  });

  it('waits to be named while the next call is asked about', async () => {
    const calls = await recording(NEW_PROSPECT);
    calls.opened({ id: 'm2', app: 'zoom' });
    expect(calls.view()!.stage).toBe('recording');
    calls.closed('m1');
    calls.ended('m1');
    calls.opened({ id: 'm2', app: 'zoom' });
    await asked(calls);
    calls.notSales();
    expect(calls.view()!.stage).toBe('naming');
    await calls.name({ name: 'Nia', email: '' });
    expect(name).toHaveBeenCalledExactlyOnceWith(token.mock.calls[0]![0], { name: 'Nia', email: '' });
    await quiet(calls);
  });
});

describe('not recording on this computer', () => {
  it.each(['bot', 'off'] as const)('saves %s for a booked call and records nothing', async (by) => {
    const calls = await opened();
    recordBy.mockResolvedValueOnce('The bot could not be reached.');
    calls.pick('b1');
    await calls.leave(by);
    expect(calls.view()!.problem).toBe('The bot could not be reached.');
    await calls.leave(by);
    expect(recordBy.mock.calls).toEqual([['b1', by], ['b1', by]]);
    expect(calls.view()).toBeNull();
    expect(token).not.toHaveBeenCalled();
  });

  it('sends no bot to a new prospect, and saves nothing about one not recorded', async () => {
    const calls = await opened();
    calls.pick(NEW_PROSPECT);
    await calls.leave('bot');
    expect(calls.view()!.stage).toBe('choosing');
    await calls.leave('off');
    expect(calls.view()).toBeNull();
    expect(recordBy).not.toHaveBeenCalled();
    expect(token).not.toHaveBeenCalled();
  });

  it("closes for one that isn't a sales call, and records nothing", async () => {
    const calls = await opened();
    calls.pick('b1');
    calls.notSales();
    expect(calls.view()).toBeNull();
    expect(token).not.toHaveBeenCalled();
    expect(recordBy).not.toHaveBeenCalled();
  });
});

describe('asking first', () => {
  beforeEach(() => void (choices = { remindToAsk: true, chatNote: true }));

  async function askedFor(pick = 'b1') {
    const calls = await opened();
    calls.pick(pick);
    await calls.record();
    expect(calls.view()).toMatchObject({ stage: 'asking', busy: false, problem: null });
    return calls;
  }
  async function saidYes(pick = 'b1') {
    const calls = await askedFor(pick);
    await calls.answer(true);
    expect(calls.view()!.stage).toBe('recording');
    clock = 60_000;
    return calls;
  }

  it('records nothing before a yes, with the bot already off the call', async () => {
    const calls = await askedFor();
    expect(token).toHaveBeenCalledOnce();
    expect(recall.record).not.toHaveBeenCalled();
    expect(calls.view()).toMatchObject({ who: 'Dana', chatNote: true });
    await calls.answer(true);
    expect(recall.record).toHaveBeenCalledExactlyOnceWith('m1', 'tok');
    expect(token).toHaveBeenCalledOnce();
    expect(calls.view()!.stage).toBe('recording');
  });

  it('records nothing after a no, and stays until the call ends or the rep is done', async () => {
    const calls = await askedFor();
    recordBy.mockRejectedValueOnce(new Error('offline'));
    await calls.answer(false);
    expect(recordBy).toHaveBeenCalledExactlyOnceWith('b1', 'off');
    expect(calls.view()).toMatchObject({ stage: 'declined', busy: false, problem: null, canAskAgain: true });
    calls.joined('m1', { id: 3, name: 'Lee Park' });
    expect(calls.view()!.late).toBeNull();
    calls.closed('m1');
    expect(calls.view()).toBeNull();
    expect(recall.record).not.toHaveBeenCalled();

    const other = await askedFor(NEW_PROSPECT);
    await other.answer(false);
    expect(recordBy).toHaveBeenCalledOnce();
    other.done();
    await quiet(other);
  });

  it("shows that call's questions from the yes or the no, and never while a call is picked", async () => {
    const calls = await opened();
    calls.pick('b1');
    choices.remindToAsk = true;
    await calls.record();
    expect(calls.view()).toMatchObject({ stage: 'asking', live: null });
    await calls.answer(false);
    expect(calls.view()).toMatchObject({ stage: 'declined', live: 'live1' });
    calls.askAgain();
    await calls.answer(true);
    expect(calls.view()).toMatchObject({ stage: 'recording', live: 'live1' });
    await calls.stop();
    calls.ended('m1');
    expect(calls.view()).toBeNull();
  });

  it('can ask again after a no, and puts the call back on this computer', async () => {
    const calls = await askedFor();
    await calls.answer(false);
    calls.askAgain();
    expect(calls.view()!.stage).toBe('asking');
    await calls.answer(true);
    expect(calls.view()!.stage).toBe('recording');
    expect(token.mock.calls[1]).toEqual(token.mock.calls[0]);
  });

  it('gets leave again when a yes could not start, and closes with the call', async () => {
    const calls = await askedFor();
    recall.record.mockRejectedValueOnce(new Error('no'));
    await calls.answer(true);
    expect(calls.view()).toMatchObject({ stage: 'asking', problem: 'The recording could not start. Try again.' });
    await calls.answer(true);
    expect(token.mock.calls[1]).toEqual(token.mock.calls[0]);
    expect(calls.view()!.stage).toBe('recording');

    const other = await askedFor();
    other.closed('m1');
    await other.answer(true);
    expect(other.view()).toBeNull();
    expect(recall.record).toHaveBeenCalledTimes(2);
  });

  it('asks each late joiner once, by name', async () => {
    const calls = await askedFor();
    calls.joined('m1', { id: 1, name: 'Sam Rep' });
    await calls.answer(true);
    // Recall names who is already there as the recording begins.
    clock = 9_000;
    calls.joined('m1', { id: 2, name: 'Dana Ortiz' });
    clock = 60_000;
    calls.joined('m1', { id: 2, name: 'Dana Ortiz' });
    calls.joined('m1', { id: 9, name: 'Dana Ortiz' });
    expect(calls.view()!.late).toBeNull();
    calls.joined('other', { id: 3, name: 'Lee Park' });
    calls.joined('m1', { id: 3, name: 'Lee Park' });
    calls.joined('m1', { id: 4, name: null });
    expect(calls.view()!.late).toEqual({ name: 'Lee Park' });
    await calls.lateAnswer(true);
    expect(calls.view()!.late).toEqual({ name: null });
    await calls.lateAnswer(true);
    expect(calls.view()).toMatchObject({ stage: 'recording', late: null });
    calls.joined('m1', { id: 3, name: 'Lee Park' });
    expect(calls.view()!.late).toBeNull();
    expect(recall.stop).not.toHaveBeenCalled();
  });

  it('stops for a late joiner who says no, and a later yes is a new recording', async () => {
    const calls = await saidYes();
    calls.joined('m1', { id: 3, name: 'Lee Park' });
    recall.stop.mockRejectedValueOnce(new Error('busy'));
    await calls.lateAnswer(false);
    expect(calls.view()).toMatchObject({ stage: 'recording', late: { name: 'Lee Park' }, problem: 'The recording could not be stopped. Try again.' });
    await calls.lateAnswer(false);
    calls.ended('m1');
    expect(calls.view()).toMatchObject({ stage: 'declined', late: null, problem: null });
    calls.askAgain();
    await calls.answer(true);
    expect(calls.view()!.stage).toBe('recording');
    expect(token.mock.calls[1]![0]).not.toBe(token.mock.calls[0]![0]);
  });

  it('still names a new prospect whose recording was cut short by a no', async () => {
    const calls = await saidYes(NEW_PROSPECT);
    calls.joined('m1', { id: 3, name: null });
    await calls.lateAnswer(false);
    calls.ended('m1');
    expect(calls.view()).toMatchObject({ stage: 'declined', canAskAgain: false });
    calls.askAgain();
    expect(calls.view()!.stage).toBe('declined');
    calls.closed('m1');
    expect(calls.view()!.stage).toBe('naming');
  });

  it('says when the chat note was not posted', async () => {
    const calls = await saidYes();
    calls.noteFailed('other');
    expect(calls.view()!.noteFailed).toBe(false);
    calls.noteFailed('m1');
    expect(calls.view()!.noteFailed).toBe(true);
  });

  it('asks nobody when the rep turned the reminder off, and leaves the note out when that is off', async () => {
    choices = { remindToAsk: false, chatNote: false };
    const calls = await recording('b1');
    expect(token).toHaveBeenCalledWith(expect.any(String), 'b1', { chatNote: false, source: undefined });
    clock = 60_000;
    calls.joined('m1', { id: 3, name: 'Lee Park' });
    expect(calls.view()!.late).toBeNull();
  });
});

describe('when recording stops by itself', () => {
  const at = new Date(2026, 11, 29, 17, 42).getTime();

  it('says when and why, and goes on in a second recording of the same call', async () => {
    const calls = await recording('b1');
    expect(began).toHaveBeenLastCalledWith({ id: token.mock.calls[0]![0], name: 'Ridge Roofing', bookingId: 'b1' });
    calls.online(false);
    expect(calls.view()).toMatchObject({ stage: 'recording', offline: true });
    clock = at;
    calls.ended('m1', 'internet');
    expect(calls.view()).toMatchObject({ stage: 'stopped', stopped: { at: '5:42 PM', why: 'internet' }, offline: false, needsName: false, live: 'live1' });
    expect(over).toHaveBeenCalledExactlyOnceWith(token.mock.calls[0]![0]);

    // Still no internet.
    token.mockResolvedValueOnce({ problem: "Prepwon can't connect." });
    await calls.startAgain();
    expect(calls.view()).toMatchObject({ stage: 'stopped', problem: "Prepwon can't connect." });
    calls.online(true);
    await calls.startAgain();
    expect(calls.view()).toMatchObject({ stage: 'recording', stopped: null, problem: null });
    const [first, second] = [token.mock.calls[0]!, token.mock.calls.at(-1)!];
    expect(second[1]).toBe('b1');
    expect(second[0]).not.toBe(first[0]);
    expect(began).toHaveBeenCalledTimes(2);
  });

  it('is over with the call, or when the rep leaves the rest unrecorded', async () => {
    let calls = await recording('b1');
    calls.ended('m1');
    expect(calls.view()!.stage).toBe('stopped');
    calls.closed('m1');
    expect(calls.view()).toBeNull();

    calls = await recording('b1');
    calls.ended('m1');
    calls.done();
    calls.opened({ id: 'm1', app: 'meet' });
    await quiet(calls);
  });

  it('needs the name of a new prospect to go on, and does not ask for it again', async () => {
    const calls = await recording(NEW_PROSPECT);
    calls.ended('m1');
    expect(calls.view()).toMatchObject({ stage: 'stopped', needsName: true });
    await calls.startAgain(' ');
    expect(calls.view()).toMatchObject({ stage: 'stopped', problem: 'Add their name first.' });
    name.mockResolvedValueOnce({ problem: 'Try again.' });
    await calls.startAgain('Nia Cole');
    expect(calls.view()).toMatchObject({ stage: 'stopped', needsName: true, problem: 'Try again.' });
    await calls.startAgain(' Nia Cole ');
    expect(calls.view()).toMatchObject({ stage: 'recording', title: 'Nia Cole' });
    expect(token.mock.calls.at(-1)![1]).toBe('named');
    expect(began).toHaveBeenLastCalledWith({ id: token.mock.calls.at(-1)![0], name: 'Nia Cole', bookingId: 'named' });
    calls.closed('m1');
    calls.ended('m1');
    expect(calls.view()).toBeNull();
  });

  it("goes on with the call Recall's program finds again under another id", async () => {
    const calls = await recording('b1');
    calls.ended('m1', 'program');
    calls.opened({ id: 'm9', app: 'meet' });
    calls.closed('m1');
    expect(calls.view()!.stage).toBe('stopped');
    await calls.startAgain();
    expect(recall.record).toHaveBeenLastCalledWith('m9', 'tok');
    // Any other new call is not this one.
    calls.ended('m9', 'internet');
    calls.opened({ id: 'm10', app: 'meet' });
    calls.closed('m9');
    await asked(calls);
  });

  it('keeps an end the rep pressed that failed from hiding a later one', async () => {
    const calls = await recording('b1');
    recall.stop.mockRejectedValueOnce(new Error('no'));
    await calls.stop();
    expect(calls.view()!.stage).toBe('recording');
    calls.ended('m1');
    expect(calls.view()!.stage).toBe('stopped');
  });
});

describe('recording the rep starts themselves', () => {
  const MINUTE = 60_000;

  /** Up to the yes. */
  async function talking(pick = 'b1', source: 'room' | 'app' = 'room', instead: Partial<CallDeps> = {}) {
    const calls = make(instead);
    await calls.startMyself(source);
    calls.pick(pick);
    await calls.record();
    expect(calls.view()).toMatchObject({ stage: 'asking', source });
    expect(recall.record).not.toHaveBeenCalled();
    await calls.answer(true);
    expect(calls.view()).toMatchObject({ stage: 'recording', busy: false, problem: null });
    return calls;
  }
  /** Lets the check for a recording left on run. */
  const checked = () => new Promise((r) => setTimeout(r, 12));

  it.each(['room', 'app'] as const)('picks its call, always asks first, and goes on until the rep ends it (%s)', async (source) => {
    // The reminder to ask is off, and still it asks.
    const calls = await talking('b1', source);
    expect(token).toHaveBeenCalledExactlyOnceWith(expect.any(String), 'b1', { chatNote: false, source });
    expect(recall.record).toHaveBeenCalledExactlyOnceWith('sound-1', 'tok');
    expect(began).toHaveBeenCalledExactlyOnceWith({ id: token.mock.calls[0]![0], name: 'Ridge Roofing', bookingId: 'b1' });
    await calls.stop();
    expect(recall.stop).toHaveBeenCalledExactlyOnceWith('sound-1');
    calls.ended('sound-1');
    expect(calls.view()).toBeNull();
    expect(over).toHaveBeenCalledOnce();
  });

  it('records nothing after a no, and can ask again', async () => {
    const calls = make();
    await calls.startMyself('room');
    calls.pick('b1');
    await calls.record();
    await calls.answer(false);
    expect(calls.view()).toMatchObject({ stage: 'declined', live: 'live1' });
    expect(recall.record).not.toHaveBeenCalled();
    calls.askAgain();
    await calls.answer(true);
    expect(recall.record).toHaveBeenCalledOnce();
  });

  it('names a new prospect after the talk', async () => {
    const calls = await talking(NEW_PROSPECT);
    await calls.stop();
    calls.ended('sound-1');
    expect(calls.view()!.stage).toBe('naming');
    await calls.name({ name: 'Nia Cole', email: '' });
    expect(name).toHaveBeenCalledExactlyOnceWith(token.mock.calls[0]![0], { name: 'Nia Cole', email: '' });
    expect(calls.view()).toBeNull();
  });

  it('goes on in new sound after it stopped by itself, under the same key', async () => {
    const calls = await talking();
    const { key } = calls.view()!;
    calls.ended('sound-1', 'internet');
    expect(calls.view()).toMatchObject({ stage: 'stopped', key });
    await calls.startAgain();
    expect(calls.view()).toMatchObject({ stage: 'recording', key });
    expect(recall.record.mock.calls.map(([id]) => id)).toEqual(['sound-1', 'sound-2']);
    // Late news of the first recording does not touch the second.
    calls.ended('sound-1');
    expect(calls.view()!.stage).toBe('recording');
  });

  it('says so when it cannot start, and tries again', async () => {
    const calls = make();
    await calls.startMyself('room');
    calls.pick('b1');
    await calls.record();
    recall.prepare.mockRejectedValueOnce(new Error('no sound'));
    await calls.answer(true);
    expect(calls.view()).toMatchObject({ stage: 'asking', problem: 'The recording could not start. Try again.' });
    await calls.answer(true);
    expect(calls.view()!.stage).toBe('recording');
    expect(token.mock.calls[1]![0]).toBe(token.mock.calls[0]![0]);
  });

  it("says where to allow it when a Mac won't, before anyone is asked", async () => {
    recall.mayHear.mockResolvedValueOnce(false);
    const calls = make();
    await calls.startMyself('room');
    calls.pick('b1');
    choices.remindToAsk = true;
    await calls.record();
    expect(calls.view()).toMatchObject({ stage: 'choosing', problem: expect.stringContaining('System Settings') });
    expect(token).not.toHaveBeenCalled();
    await calls.record();
    expect(calls.view()!.stage).toBe('asking');
  });

  it("offers a new prospect when today's calls don't load", async () => {
    today.mockRejectedValue(new Error('offline'));
    const calls = make();
    await calls.startMyself('room');
    expect(calls.view()).toMatchObject({ stage: 'choosing', calls: [], problem: "Today's calls didn't load. Check your internet." });
    calls.pick(NEW_PROSPECT);
    expect(calls.view()).toMatchObject({ pick: NEW_PROSPECT, problem: null });
  });

  it('leaves a call that is already up, and is not dropped when the rep stops watching', async () => {
    let calls = await opened();
    await calls.startMyself('room');
    expect(calls.view()).toMatchObject({ key: 'm1', source: null });
    calls = make();
    watching = false;
    await calls.startMyself('room');
    calls.watchingChanged();
    expect(calls.view()).toMatchObject({ stage: 'choosing', source: 'room' });
    calls.notSales();
    expect(calls.view()).toBeNull();
  });

  it('asks about a call that opened meanwhile once it is over', async () => {
    const calls = await talking();
    calls.opened({ id: 'm1', app: 'meet' });
    await checked();
    expect(calls.view()).toMatchObject({ stage: 'recording', source: 'room' });
    await calls.stop();
    calls.ended('sound-1');
    await asked(calls);
    expect(calls.view()).toMatchObject({ key: 'm1', source: null });
  });

  it('asks if it was left on after ten minutes with no words, until someone speaks or the rep keeps it', async () => {
    const calls = await talking('b1', 'room', { checkMs: 1 });
    clock = 9 * MINUTE;
    calls.heard();
    clock = 18 * MINUTE;
    await checked();
    expect(calls.view()!.still).toBeNull();
    clock = 19 * MINUTE;
    await checked();
    expect(calls.view()).toMatchObject({ stage: 'recording', still: 'quiet' });
    calls.heard();
    expect(calls.view()!.still).toBeNull();
    clock = 29 * MINUTE;
    await checked();
    expect(calls.view()!.still).toBe('quiet');
    calls.keep();
    await checked();
    expect(calls.view()!.still).toBeNull();
    clock = 39 * MINUTE;
    await checked();
    expect(calls.view()!.still).toBe('quiet');
    // It never stops by itself.
    expect(recall.stop).not.toHaveBeenCalled();
  });

  it('asks every hour while people talk, and hearing them is no answer', async () => {
    const calls = await talking('b1', 'app', { checkMs: 1 });
    const talkUntil = async (minute: number) => {
      clock = minute * MINUTE;
      calls.heard();
      await checked();
    };
    await talkUntil(59);
    expect(calls.view()!.still).toBeNull();
    await talkUntil(60);
    expect(calls.view()!.still).toBe('long');
    await talkUntil(61);
    expect(calls.view()!.still).toBe('long');
    calls.keep();
    await talkUntil(120);
    expect(calls.view()!.still).toBeNull();
    await talkUntil(121);
    expect(calls.view()!.still).toBe('long');
    await calls.stop();
    calls.ended('sound-1');
    expect(calls.view()).toBeNull();
  });

  it('never asks that about a call in a meeting app, which ends by itself', async () => {
    const calls = make({ checkMs: 1 });
    calls.opened({ id: 'm1', app: 'meet' });
    await asked(calls);
    calls.pick('b1');
    await calls.record();
    clock = 200 * MINUTE;
    await checked();
    expect(calls.view()).toMatchObject({ stage: 'recording', still: null });
  });
});

describe('quiet', () => {
  it('is only while no call is open and nothing waits for the rep', async () => {
    const calls = make();
    expect(calls.quiet()).toBe(true);
    // Also one in an app the rep did not allow.
    calls.opened({ id: 'm1', app: 'teams' });
    expect(calls.quiet()).toBe(false);
    calls.closed('m1');
    expect(calls.quiet()).toBe(true);
    await calls.startMyself('room');
    expect(calls.quiet()).toBe(false);
    calls.notSales();
    expect(calls.quiet()).toBe(true);
  });
});
