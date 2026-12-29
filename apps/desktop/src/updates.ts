import type { AppUpdater } from 'electron-updater';

/** What this app uses of electron-updater. */
export type Updater = Pick<AppUpdater, 'autoDownload' | 'autoInstallOnAppQuit' | 'disableDifferentialDownload' | 'checkForUpdates' | 'on'> & { install(silent: boolean, openAfter: boolean): boolean };

export interface UpdatesDeps {
  updater: Updater;
  /** Nobody would notice a restart: no call, nothing saving, no window open, and nobody at the computer. */
  unseen(): boolean;
  quit(): void;
  /** Runs once the app has quit, with its exit code. */
  onQuit(run: (exitCode: number) => void): void;
  /** Written down before a restart nobody asked for, so the app comes back without a window. */
  staysHidden(): void;
  changed(): void;
  checkMs?: number;
  tryMs?: number;
}

/** Gets new versions in the background. One goes in when the app quits, when the rep says so, or when nobody would notice. */
export function createUpdates({ updater, unseen, quit, onQuit, staysHidden, changed, checkMs = 4 * 60 * 60_000, tryMs = 60_000 }: UpdatesDeps) {
  let ready = false;
  let openAfter = false;

  updater.autoDownload = true;
  // The installer's name never changes, so there is no older one to take unchanged parts from.
  updater.disableDifferentialDownload = true;
  // Ours goes first on quitting, and the updater installs only once.
  updater.autoInstallOnAppQuit = true;
  updater.on('update-downloaded', () => {
    ready = true;
    changed();
  });
  // Offline, or the site is down: the next check tries again.
  updater.on('error', (error) => console.error('Not updated', error));
  onQuit((exitCode) => {
    if (ready && openAfter && exitCode === 0) updater.install(true, true);
  });

  const check = () => void updater.checkForUpdates().catch(() => {});
  check();
  setInterval(() => ready || check(), checkMs).unref();
  setInterval(() => {
    if (!ready || !unseen()) return;
    staysHidden();
    restart();
  }, tryMs).unref();

  /** Quitting asks first while a call is recorded or saved, and the update waits for the answer. */
  function restart(): void {
    if (!ready) return;
    openAfter = true;
    quit();
  }

  return {
    ready: () => ready,
    restart,
    /** The rep quits for good: an update still goes in, and Prepwon stays closed. */
    stayClosed: () => void (openAfter = false),
  };
}
