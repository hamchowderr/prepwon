import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type CallDeps, createCalls, NEW_PROSPECT } from '../src/calls.ts';
import type { NextCall } from '../src/menu.ts';

const booked = (bookingId: string, name: string, person: string | null = null): NextCall => ({ bookingId, name, person, startsAt: new Date(new Date().setHours(17, 30, 0, 0)).toISOString(), meetingUrl: null });
const TODAY = [booked('b1', 'Ridge Roofing', 'Dana Ortiz'), booked('b2', 'Priya Raman')];

let watching: boolean;
const recall = { record: vi.fn(async (_id: string, _token: string) => {}), stop: vi.fn(async (_id: string) => {}) };
const today = vi.fn<CallDeps['today']>();
const token = vi.fn<CallDeps['token']>();
const recordBy = vi.fn<CallDeps['recordBy']>();
const name = vi.fn<CallDeps['name']>();

const make = (over: Partial<CallDeps> = {}) =>
  createCalls({ recall: Promise.resolve(recall), today, token, recordBy, name, allowed: (app) => app !== 'teams', watching: () => watching, changed: () => {}, againMs: 5, ...over });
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
  today.mockResolvedValue(TODAY);
  token.mockResolvedValue({ uploadToken: 'tok' });
  recordBy.mockResolvedValue(null);
  name.mockResolvedValue(null);
});

describe('when a call opens', () => {
  it("asks which of today's calls it is, with none picked", async () => {
    const calls = await opened();
    expect(calls.view()).toEqual({
      key: 'm1',
      stage: 'choosing',
      calls: [{ id: 'b1', name: 'Ridge Roofing', detail: 'Dana Ortiz, Today at 5:30 PM' }, { id: 'b2', name: 'Priya Raman', detail: 'Today at 5:30 PM' }],
      pick: null,
      title: 'A New Prospect',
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
    expect(token).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^[0-9a-f-]{36}$/), 'b1');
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
      return { uploadToken: 'tok' };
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
    name.mockResolvedValueOnce('Check the email.');
    await calls.name({ name: 'Nia', email: 'x' });
    expect(calls.view()).toMatchObject({ stage: 'naming', problem: 'Check the email.' });
    await calls.name({ name: 'Nia', email: '' });
    expect(name).toHaveBeenLastCalledWith(id, { name: 'Nia', email: '' });
    expect(calls.view()).toBeNull();
  });

  it('can be left without a name', async () => {
    const calls = await recording(NEW_PROSPECT);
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
