/**
 * Pacing of Firecrawl calls: the per-minute window every call waits in, the
 * wait for the reset time a 429 names, and the retries of other failures.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { rateLimitResetMs, resetFirecrawlPace, withFirecrawlRetry } from '../src/firecrawl-client.ts';

const limited = (seconds: number) =>
  Object.assign(new Error(`Rate limit exceeded. Consumed (req/min): 31, Remaining: 0. Upgrade your plan or try again later, please retry after ${seconds}s, resets at Thu Dec 17 2026`), {
    status: 429,
  });

describe('Firecrawl pacing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    resetFirecrawlPace();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    process.env.FIRECRAWL_RATE_PER_MIN = '0';
    resetFirecrawlPace();
  });

  it('holds the call over the per-minute limit until the oldest leaves the window', async () => {
    process.env.FIRECRAWL_RATE_PER_MIN = '2';
    const started: number[] = [];
    const call = () => withFirecrawlRetry(async () => started.push(Date.now()), { label: 'test' });
    const t0 = Date.now();

    const calls = [call(), call(), call()];
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toHaveLength(2);

    await vi.advanceTimersByTimeAsync(59_999);
    expect(started).toHaveLength(2);

    await vi.advanceTimersByTimeAsync(1);
    await Promise.all(calls);
    expect(started.map((t) => t - t0)).toEqual([0, 0, 60_000]);
  });

  it('does not pace when the limit is 0', async () => {
    process.env.FIRECRAWL_RATE_PER_MIN = '0';
    let count = 0;
    await Promise.all(Array.from({ length: 50 }, () => withFirecrawlRetry(async () => count++, { label: 'test' })));
    expect(count).toBe(50);
  });

  it('retries a 429 after the reset time Firecrawl names, and holds other calls until then', async () => {
    const op = vi.fn().mockRejectedValueOnce(limited(7)).mockResolvedValueOnce('done');
    const other = vi.fn().mockResolvedValue('other');

    const first = withFirecrawlRetry(op, { label: 'test' });
    await vi.advanceTimersByTimeAsync(0);
    expect(op).toHaveBeenCalledTimes(1);

    const second = withFirecrawlRetry(other, { label: 'other' });
    await vi.advanceTimersByTimeAsync(7_999);
    expect(op).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await expect(first).resolves.toBe('done');
    await expect(second).resolves.toBe('other');
  });

  it('gives a rate-limited call five attempts', async () => {
    const op = vi.fn().mockRejectedValue(limited(1));
    const outcome = expect(withFirecrawlRetry(op, { label: 'test' })).rejects.toThrow('Rate limit exceeded');
    await vi.runAllTimersAsync();
    await outcome;
    expect(op).toHaveBeenCalledTimes(5);
  });

  it('retries a gateway failure or a lost connection after 1 and 2 seconds, then gives up', async () => {
    const gateway = Object.assign(new Error('Unavailable'), { status: 503 });
    const op = vi.fn().mockRejectedValueOnce(gateway).mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce('done');
    const call = withFirecrawlRetry(op, { label: 'test' });
    await vi.advanceTimersByTimeAsync(999);
    expect(op).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(op).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(call).resolves.toBe('done');

    const down = vi.fn().mockRejectedValue(gateway);
    const outcome = expect(withFirecrawlRetry(down, { label: 'test' })).rejects.toThrow('Unavailable');
    await vi.runAllTimersAsync();
    await outcome;
    expect(down).toHaveBeenCalledTimes(3);
  });

  it('does not retry a call Firecrawl refused for good', async () => {
    const op = vi.fn().mockRejectedValue(Object.assign(new Error('Payment required'), { status: 402 }));
    await expect(withFirecrawlRetry(op, { label: 'test' })).rejects.toThrow('Payment required');
    expect(op).toHaveBeenCalledTimes(1);
  });
});

describe('rateLimitResetMs', () => {
  it('reads the reset from the message and adds a second', () => {
    expect(rateLimitResetMs(limited(23))).toBe(24_000);
  });

  it('caps the wait at 65 seconds', () => {
    expect(rateLimitResetMs(limited(600))).toBe(65_000);
  });

  it('is null when the message names no reset', () => {
    expect(rateLimitResetMs(Object.assign(new Error('Rate limited'), { status: 429 }))).toBeNull();
  });
});
