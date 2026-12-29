import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { soundPermissions, startRecall } from '../src/recall.ts';
import { fakeSdk } from './fake-sdk.ts';

const WAIT = 50;
const FOUND_AGAIN = 1000;

async function setup(sound?: Parameters<typeof startRecall>[2]) {
  const fake = fakeSdk();
  const heard: string[] = [];
  const recall = await startRecall(
    fake.sdk,
    {
      opened: ({ id, app }) => heard.push(`opened ${id} ${app}`),
      closed: (id) => heard.push(`closed ${id}`),
      ended: (id, why) => heard.push(`ended ${id}${why ? ` ${why}` : ''}`),
      online: (is) => heard.push(is ? 'online' : 'offline'),
      joined: (id, who) => heard.push(`joined ${id} ${who.id} ${who.name}`),
      noteFailed: (id) => heard.push(`no note ${id}`),
    },
    sound,
    WAIT,
    FOUND_AGAIN,
  );
  const record = async (id: string) => {
    const done = recall.record(id, 'token').then(() => 'recording', (e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(WAIT);
    return done;
  };
  return { fake, heard, recall, record };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('hearing about meetings', () => {
  it('names the app, also when Recall learns it later', async () => {
    const { fake, heard } = await setup();
    fake.meeting('a', true, 'google-meet');
    fake.meeting('b', true);
    fake.updated('b', 'zoom');
    fake.meeting('c', true, 'teams');
    fake.meeting('d', true, 'webex');
    fake.meeting('b', false);
    fake.updated('b', 'zoom'); // after it closed
    fake.meeting('b', false);
    expect(heard).toEqual(['opened a meet', 'opened b null', 'opened b zoom', 'opened c teams', 'opened d null', 'closed b']);
  });

  it('keeps meetings open while Recall starts again, and closes those it does not find', async () => {
    const { fake, heard, recall } = await setup();
    fake.meeting('kept', true, 'zoom');
    fake.meeting('gone', true, 'zoom');
    fake.exit();
    expect(recall.inMeeting()).toBe(false);
    fake.meeting('kept', true, 'zoom');
    expect(recall.inMeeting()).toBe(true);
    expect(heard).not.toContain('closed gone');
    await vi.advanceTimersByTimeAsync(FOUND_AGAIN);
    expect(heard.filter((h) => h.startsWith('closed'))).toEqual(['closed gone']);
  });
});

describe('recording a meeting', () => {
  it('waits for Recall to begin, and hears the end once', async () => {
    const { fake, heard, recall, record } = await setup();
    expect(await record('a')).toBe('recording');
    expect(fake.started).toEqual(['a token']);
    await recall.stop('a');
    await vi.advanceTimersByTimeAsync(WAIT);
    fake.ended('a');
    expect(heard).toEqual(['ended a']);
  });

  it.each([['silent', 'Recall did not start recording'], ['throws', 'No such meeting']] as const)('stops one that is %s, so it cannot start unseen', async (answer, why) => {
    const { fake, heard, record } = await setup();
    fake.recording.answer = answer;
    expect(await record('a')).toBe(why);
    expect(fake.stopped).toEqual(['a']);
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(heard).toEqual([]);
  });

  it('fails when it ends before it began, and is over when Recall stops running', async () => {
    const { fake, heard, recall, record } = await setup();
    fake.recording.answer = 'silent';
    const early = expect(recall.record('a', 'token')).rejects.toThrow('The recording ended before it began');
    fake.ended('a');
    await early;
    fake.recording.answer = 'begins';
    await record('b');
    fake.exit();
    expect(heard).toEqual(['ended b program']);
  });

  it('says when no internet ended it', async () => {
    const { fake, heard, record } = await setup();
    await record('a');
    fake.network('disconnected');
    fake.ended('a');
    fake.network('reconnected');
    await record('b');
    fake.ended('b');
    expect(heard).toEqual(['offline', 'ended a internet', 'online', 'ended b']);
  });

  it('hears who joins, and when the chat note was not posted', async () => {
    const { fake, heard } = await setup();
    fake.join('a', 1, ' Dana Ortiz ');
    fake.join('a', 2, '');
    fake.join('a', 3, null);
    for (const sent of ['sent', 'cancelled', 'timeout'] as const) fake.note('a', sent);
    expect(heard).toEqual(['joined a 1 Dana Ortiz', 'joined a 2 null', 'joined a 3 null', 'no note a']);
  });

  it('records the sound of the computer itself, with no meeting', async () => {
    const { fake, heard, recall, record } = await setup();
    const id = await recall.prepare();
    expect(await record(id)).toBe('recording');
    expect(await recall.prepare()).not.toBe(id);
    const stopping = recall.stop(id);
    await vi.advanceTimersByTimeAsync(WAIT);
    await stopping;
    expect(fake.started).toEqual([`${id} token`]);
    expect(heard).toEqual([`ended ${id}`]);
  });
});

describe("being let to record the computer's own sound", () => {
  const ask = async (recall: Awaited<ReturnType<typeof setup>>['recall']) => {
    const may = recall.mayHear();
    await vi.advanceTimersByTimeAsync(2 * WAIT);
    return may;
  };

  it('needs nothing on Windows, and on a Mac what its version calls it', () => {
    expect(soundPermissions('win32', '10.0.26100')).toEqual([]);
    expect(['22.6.0', '23.1.0'].map((r) => soundPermissions('darwin', r)[1])).toEqual(['screen-capture', 'screen-capture']);
    expect(['23.2.0', '26.0.0'].map((r) => soundPermissions('darwin', r))).toEqual([['microphone', 'system-audio'], ['microphone', 'system-audio']]);
  });

  it('asks a Mac once', async () => {
    const { fake, recall } = await setup(['microphone', 'system-audio']);
    expect(await ask(recall)).toBe(true);
    expect(await ask(recall)).toBe(true);
    expect(fake.requests).toEqual(['microphone', 'system-audio']);
  });

  it.each(['denied', 'silent', 'throws'])('takes %s for a no', async (answer) => {
    const { fake, recall } = await setup(['microphone', 'system-audio']);
    fake.answers['system-audio'] = answer;
    expect(await ask(recall)).toBe(false);
  });
});
