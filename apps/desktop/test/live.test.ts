import type { BesideView } from '@prepwon/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { followCall } from '../src/live.ts';

const beside = (label: string) => ({ now: { label } }) as BesideView;
const message = (label: string) => `data: ${JSON.stringify({ transcript: [], beside: beside(label) })}\n\n`;

/** An answer sent in parts, and kept open unless it `ends`. */
function answer(parts: string[], ends = true): Response {
  return new Response(
    new ReadableStream({
      start(to) {
        for (const p of parts) to.enqueue(new TextEncoder().encode(p));
        if (ends) to.close();
      },
    }),
  );
}

const value = vi.fn();
const lost = vi.fn();
let stop = () => {};
const labels = () => value.mock.calls.map(([b]) => b.now.label);
afterEach(() => {
  stop();
  vi.resetAllMocks();
});

describe('following a call', () => {
  it('hears each view, however it is cut up on the way', async () => {
    const whole = message('One · Ünïcode');
    stop = followCall(async () => answer([whole.slice(0, 20), whole.slice(20), ': ping\n\n', message('Two')], false), { value, lost });
    await vi.waitFor(() => expect(labels()).toEqual(['One · Ünïcode', 'Two']));
    expect(lost).not.toHaveBeenCalled();
  });

  it('keeps only the newest of several that arrive together', async () => {
    stop = followCall(async () => answer([message('One') + message('Two')], false), { value, lost });
    await vi.waitFor(() => expect(labels()).toEqual(['Two']));
  });

  it('says when it is cut off, and carries on once it can', async () => {
    const open = vi.fn<() => Promise<Response>>();
    open.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(new Response('no', { status: 401 })).mockResolvedValueOnce(answer([message('One'), 'data: {"besi'])).mockResolvedValue(answer([message('Two')], false));
    stop = followCall(open, { value, lost }, 1);
    await vi.waitFor(() => expect(labels()).toEqual(['One', 'Two']));
    expect(lost).toHaveBeenCalledTimes(3);
  });

  it('asks for nothing more once stopped, and lets go of the answer', async () => {
    let given!: AbortSignal;
    const open = vi.fn(async (signal: AbortSignal) => {
      given = signal;
      return answer([message('One')]);
    });
    stop = followCall(open, { value, lost }, 1);
    stop();
    expect(given.aborted).toBe(true);
    await new Promise((r) => setTimeout(r, 15));
    expect(open).toHaveBeenCalledOnce();
    expect(value).not.toHaveBeenCalled();
    expect(lost).not.toHaveBeenCalled();
  });
});
