import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const MEETING_APPS = ['meet', 'zoom', 'teams'] as const;
export type MeetingApp = (typeof MEETING_APPS)[number];

export const SWITCHES = ['openAtStart', 'remindToAsk', 'chatNote', 'hideQuestions'] as const;
export type Switch = (typeof SWITCHES)[number];

/** What the rep chose on this computer. */
export interface Settings {
  /** Setup was finished, so it does not open by itself again. */
  done: boolean;
  /** The meeting apps Prepwon may listen in. */
  apps: Record<MeetingApp, boolean>;
  switches: Record<Switch, boolean>;
  /** The day the rep told Prepwon to stop watching for calls. */
  quietOn?: string;
}

/** The value saved under each key, or `otherwise` where there is none that can be used. */
function flags<K extends string>(keys: readonly K[], saved: unknown, otherwise: boolean): Record<K, boolean> {
  const from = (typeof saved === 'object' && saved !== null ? saved : {}) as Partial<Record<K, unknown>>;
  return Object.fromEntries(keys.map((k) => [k, typeof from[k] === 'boolean' ? from[k] : otherwise])) as Record<K, boolean>;
}

/** A file that is missing or damaged reads as a computer never set up. */
export function readSettings(file: string): Settings {
  let saved: Partial<Record<keyof Settings, unknown>> | null = null;
  try {
    saved = JSON.parse(readFileSync(file, 'utf8'));
  } catch {}
  return {
    done: saved?.done === true,
    apps: flags(MEETING_APPS, saved?.apps, false),
    switches: flags(SWITCHES, saved?.switches, true),
    ...(typeof saved?.quietOn === 'string' && { quietOn: saved.quietOn }),
  };
}

/** Whether Prepwon speaks up when a call opens. Stopping lasts until the end of that day. */
export const isWatching = (settings: Settings, now = new Date()): boolean => settings.quietOn !== now.toDateString();
export const watch = ({ quietOn: _, ...settings }: Settings, on: boolean, now = new Date()): Settings => (on ? settings : { ...settings, quietOn: now.toDateString() });

/** Written beside the old file, then put in its place, so losing power half way keeps the old one. */
export function saveSettings(file: string, settings: Settings): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.new`, JSON.stringify(settings));
  renameSync(`${file}.new`, file);
}
