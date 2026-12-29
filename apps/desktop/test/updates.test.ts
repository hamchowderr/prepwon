import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createUpdates, type Updater } from '../src/updates.ts';

const [CHECK, TRY] = [1000, 100];

function setup(check = async () => null as never) {
  const heard: Record<string, (given?: unknown) => void> = {};
  let over: (exitCode: number) => void = () => {};
  const updater = { autoInstallOnAppQuit: false, checkForUpdates: vi.fn(check), install: vi.fn(() => true), on: (event: string, listener: () => void) => (heard[event] = listener) };
  const at = { unseen: false };
  const quit = vi.fn();
  const staysHidden = vi.fn();
  const changed = vi.fn();
  const updates = createUpdates({ updater: updater as unknown as Updater, unseen: () => at.unseen, quit, onQuit: (run) => (over = run), staysHidden, changed, checkMs: CHECK, tryMs: TRY });
  return { updates, updater, at, quit, staysHidden, changed, downloaded: () => heard['update-downloaded']!(), failed: () => heard.error!(new Error('offline')), over: (exitCode = 0) => over(exitCode) };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('updating', () => {
  it('looks for a new version again and again, also after a failure, until it has one', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const t = setup(async () => Promise.reject(new Error('offline')));
    t.failed();
    await vi.advanceTimersByTimeAsync(2 * CHECK);
    expect(t.updater.checkForUpdates).toHaveBeenCalledTimes(3);
    expect(t.updates.ready()).toBe(false);
    t.downloaded();
    expect(t.updates.ready()).toBe(true);
    expect(t.changed).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(2 * CHECK);
    expect(t.updater.checkForUpdates).toHaveBeenCalledTimes(3);
  });

  it('waits until nobody would notice, then restarts without a window', async () => {
    const t = setup();
    t.at.unseen = true;
    await vi.advanceTimersByTimeAsync(TRY);
    expect(t.quit).not.toHaveBeenCalled();
    t.at.unseen = false;
    t.downloaded();
    await vi.advanceTimersByTimeAsync(5 * TRY);
    expect(t.quit).not.toHaveBeenCalled();
    t.at.unseen = true;
    await vi.advanceTimersByTimeAsync(TRY);
    expect(t.quit).toHaveBeenCalledOnce();
    expect(t.staysHidden).toHaveBeenCalledOnce();
    // The installer starts only once the app is gone.
    expect(t.updater.install).not.toHaveBeenCalled();
    t.over();
    expect(t.updater.install).toHaveBeenCalledExactlyOnceWith(true, true);
  });

  it('restarts when the rep says so, and opens its window', () => {
    const t = setup();
    t.updates.restart();
    expect(t.quit).not.toHaveBeenCalled();
    t.downloaded();
    t.updates.restart();
    expect(t.quit).toHaveBeenCalledOnce();
    expect(t.staysHidden).not.toHaveBeenCalled();
    t.over();
    expect(t.updater.install).toHaveBeenCalledExactlyOnceWith(true, true);
  });

  it('still restarts later when the rep pressed Restart but went on recording', async () => {
    const t = setup();
    t.downloaded();
    t.updates.restart();
    t.at.unseen = true;
    await vi.advanceTimersByTimeAsync(TRY);
    expect(t.quit).toHaveBeenCalledTimes(2);
    expect(t.staysHidden).toHaveBeenCalledOnce();
  });

  it('leaves the update to the updater when the rep quits for good, or the app failed', () => {
    for (const end of [(t: ReturnType<typeof setup>) => (t.updates.stayClosed(), t.over()), (t: ReturnType<typeof setup>) => t.over(1)]) {
      const t = setup();
      t.downloaded();
      // Pressed during a recording, and the rep went on recording.
      t.updates.restart();
      end(t);
      expect(t.updater.install).not.toHaveBeenCalled();
      expect(t.updater.autoInstallOnAppQuit).toBe(true);
    }
  });
});
