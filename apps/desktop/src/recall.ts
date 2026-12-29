import type RecallAiSdk from '@recallai/desktop-sdk';
import type { Permission, PermissionStatusEvent } from '@recallai/desktop-sdk';

import type { MeetingApp } from './settings.ts';

/** The parts of Recall's Desktop Recording SDK this app uses. */
export type Sdk = Pick<typeof RecallAiSdk, 'init' | 'addEventListener' | 'requestPermission' | 'prepareDesktopAudioRecording' | 'startRecording' | 'stopRecording'>;
type AppPermission = Extract<Permission, 'browser-automation' | 'zoom-raw-media' | 'teams-automation'>;
type SoundPermission = Extract<Permission, 'microphone' | 'system-audio' | 'screen-capture'>;
type Status = PermissionStatusEvent['status'];

/** A call open in a meeting app. */
export interface Meeting {
  id: string;
  /** Null until Recall knows which app it is in. */
  app: MeetingApp | null;
}

/** What stopped a recording: no internet, or Recall's own program. Null when nothing went wrong that is known. */
export type Why = 'internet' | 'program' | null;

export interface Hears {
  /** Anything about permissions or open meetings. */
  changed?(): void;
  /** A meeting opened, or more became known about it. */
  opened?(meeting: Meeting): void;
  closed?(id: string): void;
  /** A recording stopped, whoever stopped it. */
  ended?(id: string, why: Why): void;
  /** The internet went, or came back. After a minute without it, Recall stops recording. */
  online?(is: boolean): void;
  /** Someone is in a recorded meeting: there when it began, or joining later. Null when the app gives no name. */
  joined?(id: string, who: { id: number; name: string | null }): void;
  /** The note about recording did not get into the meeting's chat. */
  noteFailed?(id: string): void;
}

export interface Recall {
  /** The last thing Recall said about a permission, if anything. */
  status(permission: AppPermission): Status | undefined;
  inMeeting(): boolean;
  /** Sets one meeting app up. Recall may close and reopen that app. */
  request(permission: AppPermission): Promise<Status | 'timeout'>;
  /** Whether the computer lets Prepwon record its own sound. The first time, a Mac asks its owner. */
  mayHear(): Promise<boolean>;
  /** Gets the computer's own sound ready to record, with no meeting. Answers with its id, good for one recording. */
  prepare(): Promise<string>;
  /** Records a meeting, or sound made ready. Settles once Recall is recording; rejects when it isn't. */
  record(id: string, uploadToken: string): Promise<void>;
  stop(id: string): Promise<void>;
}

/** Recall's names for the apps. */
const APPS: Partial<Record<string, MeetingApp>> = { 'google-meet': 'meet', zoom: 'zoom', teams: 'teams' };
/** Recall's program can stop and start again. A meeting it does not find again in this time has closed. */
const FOUND_AGAIN_MS = 60_000;

/** Recall's servers our key belongs to. */
const API = 'https://us-west-2.recall.ai';

/** What a Mac's owner has to allow before the computer's own sound can be recorded. `release` is like "23.2.0", which is macOS 14.2. */
export function soundPermissions(platform: string, release: string): SoundPermission[] {
  if (platform !== 'darwin') return [];
  const [major = 0, minor = 0] = release.split('.').map(Number);
  return ['microphone', major > 23 || (major === 23 && minor >= 2) ? 'system-audio' : 'screen-capture'];
}

/** Starts Recall's SDK, which then reports meetings opening and closing. Rejects where it can't run. */
export async function startRecall(sdk: Sdk, hears: Hears, sound: SoundPermission[] = [], waitMs = 90_000, foundAgainMs = FOUND_AGAIN_MS): Promise<Recall> {
  const statuses = new Map<Permission, Status>();
  const meetings = new Set<string>();
  /** Open when Recall's program stopped, and not found again yet. */
  const unsure = new Set<string>();
  const waiting = new Map<Permission, (status: Status) => void>();
  const starting = new Map<string, { started(): void; failed(why: Error): void }>();
  const recording = new Set<string>();

  sdk.addEventListener('permission-status', ({ permission, status }) => {
    statuses.set(permission, status);
    // Recall repeats "not asked yet" while it works.
    if (status !== 'not_requested') waiting.get(permission)?.(status);
    hears.changed?.();
  });
  const open = ({ window: { id, platform } }: { window: { id: string; platform?: string } }) => {
    unsure.delete(id);
    meetings.add(id);
    hears.opened?.({ id, app: APPS[platform ?? ''] ?? null });
    hears.changed?.();
  };
  const close = (id: string) => {
    unsure.delete(id);
    if (!meetings.delete(id)) return;
    hears.closed?.(id);
    hears.changed?.();
  };
  let offline = false;
  const end = (id: string, why: Why = offline ? 'internet' : null) => {
    starting.get(id)?.failed(new Error('The recording ended before it began'));
    if (recording.delete(id)) hears.ended?.(id, why);
  };
  sdk.addEventListener('meeting-detected', open);
  sdk.addEventListener('meeting-updated', (event) => {
    if (meetings.has(event.window.id)) open(event);
  });
  sdk.addEventListener('meeting-closed', ({ window }) => close(window.id));
  sdk.addEventListener('recording-started', ({ window }) => {
    const start = starting.get(window.id);
    if (!start) return;
    recording.add(window.id);
    start.started();
  });
  sdk.addEventListener('recording-ended', ({ window }) => end(window.id));
  sdk.addEventListener('realtime-event', ({ window, event, data }) => {
    const who = (data as { data?: { participant?: { id?: unknown; name?: unknown } } } | undefined)?.data?.participant;
    if (event === 'participant_events.join' && typeof who?.id === 'number') hears.joined?.(window.id, { id: who.id, name: typeof who.name === 'string' ? who.name.trim() || null : null });
  });
  sdk.addEventListener('compliance-message-status', ({ window, status }) => {
    if (status === 'timeout') hears.noteFailed?.(window.id);
  });
  sdk.addEventListener('network-status', ({ status }) => {
    offline = status === 'disconnected';
    hears.online?.(!offline);
  });
  // It starts again by itself and reports the meetings still open. A recording it was making is over.
  sdk.addEventListener('shutdown', () => {
    for (const id of new Set([...starting.keys(), ...recording])) end(id, 'program');
    for (const id of meetings) unsure.add(id);
    setTimeout(() => [...unsure].forEach(close), foundAgainMs).unref();
  });
  await sdk.init({ apiUrl: API, acquirePermissionsOnStartup: [], restartOnError: true, telemetryMode: 'off' });

  async function request(permission: AppPermission | SoundPermission): Promise<Status | 'timeout'> {
    let timer: NodeJS.Timeout | undefined;
    const answer = new Promise<Status | 'timeout'>((resolve) => {
      waiting.set(permission, resolve);
      timer = setTimeout(() => resolve('timeout'), waitMs);
    });
    try {
      await sdk.requestPermission(permission);
      return await answer;
    } catch {
      return 'error';
    } finally {
      clearTimeout(timer);
      waiting.delete(permission);
    }
  }

  return {
    status: (permission) => statuses.get(permission),
    inMeeting: () => meetings.size > unsure.size,
    request,
    async mayHear() {
      for (const permission of sound) if (statuses.get(permission) !== 'granted' && (await request(permission)) !== 'granted') return false;
      return true;
    },
    prepare: () => sdk.prepareDesktopAudioRecording(),
    async record(id, uploadToken) {
      let timer: NodeJS.Timeout | undefined;
      const answer = new Promise<void>((started, failed) => {
        starting.set(id, { started, failed });
        timer = setTimeout(() => failed(new Error('Recall did not start recording')), waitMs);
      });
      // Until it is awaited below, a failure would count as nobody's.
      answer.catch(() => {});
      try {
        await sdk.startRecording({ windowId: id, uploadToken });
        await answer;
      } catch (error) {
        // One that starts late must not go on unseen.
        await sdk.stopRecording({ windowId: id }).catch(() => {});
        throw error;
      } finally {
        clearTimeout(timer);
        starting.delete(id);
      }
    },
    async stop(id) {
      await sdk.stopRecording({ windowId: id });
    },
  };
}
