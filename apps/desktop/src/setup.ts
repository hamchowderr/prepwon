import type { Recall } from './recall.ts';
import { MEETING_APPS, type MeetingApp, type Settings, type Switch } from './settings.ts';

/** `restart` is asked before Recall may close the app; `missing` is for when it has nothing to set up. */
const APPS = {
  meet: {
    permission: 'browser-automation',
    restart: { message: 'Your Browser May Close And Reopen', detail: 'Your tabs come back, but finish anything you are typing first.' },
    missing: 'Make Chrome or Edge your default browser, then press Allow again.',
  },
  zoom: {
    permission: 'zoom-raw-media',
    restart: { message: 'Zoom May Close And Reopen', detail: 'Finish anything you have open in Zoom first.' },
    missing: 'Install the Zoom app, then press Allow again.',
  },
  teams: {
    permission: 'teams-automation',
    restart: { message: 'Microsoft Teams May Close And Reopen', detail: 'Finish anything you have open in Teams first.' },
    missing: 'Install the Teams app, then press Allow again.',
  },
} as const;

const IN_MEETING = "You're in a call. Allow this after it ends.";
const FAILED = "That didn't work. Try again.";
const UNABLE = "Prepwon can't record calls on this computer.";

export interface AppRow {
  allowed: boolean;
  busy: boolean;
  /** What went wrong, for the rep to read. */
  problem: string | null;
}

export interface SetupView {
  first: boolean;
  microphoneBlocked: boolean;
  /** This Windows shows a black box in a shared screen where the question window is. */
  cannotHide: boolean;
  apps: Record<MeetingApp, AppRow>;
  switches: Settings['switches'];
}

interface Computer {
  /** Null where Recall can't run. */
  recall: Promise<Recall | null>;
  settings(): Settings;
  save(settings: Settings): void;
  microphoneBlocked(): boolean;
  cannotHide: boolean;
  /** Asks before an app may restart. True to go on. */
  confirm(ask: { message: string; detail: string }): Promise<boolean>;
  openAtStart(on: boolean): void;
  changed(): void;
}

/** Windows 10 version 2004, the first that leaves a window out of a shared screen. */
const FIRST_TO_HIDE = 19041;

/** Whether this Windows is too old to hide a window. `release` is like "10.0.19045". */
export const cannotHide = (platform: string, release: string): boolean => platform === 'win32' && Number(release.split('.')[2]) < FIRST_TO_HIDE;

/** What the setup screen can do. Everything the page sends is checked by the caller. */
export function createSetup(computer: Computer) {
  const busy = new Set<MeetingApp>();
  const problems = new Map<MeetingApp, string>();
  let recall: Recall | null = null;
  void computer.recall.then((r) => {
    recall = r;
    computer.changed();
  });

  const setApp = (app: MeetingApp, on: boolean) => {
    const now = computer.settings();
    computer.save({ ...now, apps: { ...now.apps, [app]: on } });
  };

  /** The reason it did not work, or null when it did. Undefined when the rep chose to wait. */
  async function allow(app: MeetingApp): Promise<string | null | undefined> {
    const { permission, restart, missing } = APPS[app];
    const ready = await computer.recall;
    if (!ready) return UNABLE;
    if (ready.inMeeting()) return IN_MEETING;
    if (ready.status(permission) !== 'granted') {
      if (!(await computer.confirm(restart))) return undefined;
      // A call may have opened while the question was up.
      if (ready.inMeeting()) return IN_MEETING;
      const status = await ready.request(permission);
      if (status !== 'granted') return status === 'not_installed' ? missing : ready.inMeeting() ? IN_MEETING : FAILED;
    }
    setApp(app, true);
    return null;
  }

  return {
    view(): SetupView {
      const { done, apps, switches } = computer.settings();
      const row = (app: MeetingApp): AppRow => {
        const status = recall?.status(APPS[app].permission);
        // An app removed or changed since has to be allowed again.
        return { allowed: apps[app] && (!status || status === 'granted'), busy: busy.has(app), problem: problems.get(app) ?? null };
      };
      return {
        first: !done,
        microphoneBlocked: computer.microphoneBlocked(),
        cannotHide: computer.cannotHide,
        apps: Object.fromEntries(MEETING_APPS.map((app) => [app, row(app)])) as SetupView['apps'],
        switches,
      };
    },

    /** Allows an app, or stops listening in one already allowed. */
    async pressApp(app: MeetingApp): Promise<void> {
      if (busy.has(app)) return;
      problems.delete(app);
      if (this.view().apps[app].allowed) setApp(app, false);
      else {
        busy.add(app);
        computer.changed();
        const problem = await allow(app).catch(() => FAILED);
        busy.delete(app);
        if (problem) problems.set(app, problem);
      }
      computer.changed();
    },

    pressSwitch(which: Switch): void {
      const now = computer.settings();
      const on = !now.switches[which];
      computer.save({ ...now, switches: { ...now.switches, [which]: on } });
      // Before setup is finished nothing on the computer changes.
      if (which === 'openAtStart' && now.done) computer.openAtStart(on);
      computer.changed();
    },

    finish(): void {
      const now = computer.settings();
      computer.save({ ...now, done: true });
      computer.openAtStart(now.switches.openAtStart);
    },
  };
}
