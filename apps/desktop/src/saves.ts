import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { when } from './menu.ts';

/** How the server says a recording that is over is doing. */
const STATES = ['saving', 'saved', 'ready', 'no_notes', 'lost'] as const;
export type SaveState = (typeof STATES)[number];
export const isSaveState = (value: unknown): value is SaveState => (STATES as readonly unknown[]).includes(value);

/** One recording this computer made. */
interface Recording {
  id: string;
  name: string;
  /** Recordings with the same one are parts of one call. Null for a new prospect not named yet. */
  bookingId: string | null;
  startedAt: string;
}

interface Kept extends Recording {
  state: 'recording' | SaveState;
  /** Prepwon closed before it was saved. */
  cutOff: boolean;
}

export interface SavesView {
  heading: string;
  text: string;
  rows: { name: string; detail: string; state: string; bookingId: string | null }[];
  /** Closing the window doesn't stop it. */
  going: boolean;
}

export interface SavesDeps {
  file: string;
  /** Null while it can't be asked: offline, or signed out. `gone` is a recording this rep can't see. */
  check(id: string, giveUp: boolean): Promise<SaveState | 'gone' | null>;
  changed(): void;
  everyMs?: number;
  now?: () => Date;
}

/** Answers of "still saving", ten seconds apart, before a recording counts as lost: half an hour. */
const SAVING_TRIES = 180;
/** Answers of "saved, no notes yet" before the window stops waiting for them. */
const NOTES_TRIES = 60;

const LABELS: Record<Kept['state'], string> = { recording: 'Recording', saving: 'Saving', saved: 'Saved, Writing Notes', ready: 'Notes Ready', no_notes: 'Saved, No Notes', lost: 'Not Saved' };

/** A file that is missing or damaged reads as nothing left to save. */
function read(file: string): Kept[] {
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8')) as Kept[];
    // A crash leaves them as they were. They are over now.
    return saved.filter((r) => typeof r.id === 'string' && typeof r.name === 'string' && typeof r.startedAt === 'string').map((r) => ({ ...r, state: 'saving', cutOff: true }));
  } catch {
    return [];
  }
}

/** Follows each recording until it is saved and has its notes. What isn't saved yet is written down, so the next start picks it up. */
export function createSaves({ file, check, changed, everyMs = 10_000, now = () => new Date() }: SavesDeps) {
  let kept = read(file);
  let closed = false;

  function keep() {
    const unsaved = kept.filter((r) => r.state === 'recording' || r.state === 'saving' || r.state === 'lost');
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(`${file}.new`, JSON.stringify(unsaved));
      renameSync(`${file}.new`, file);
    } catch (error) {
      console.error('Recordings not written down', error);
    }
  }
  function set(r: Kept, state: Kept['state']) {
    r.state = state;
    keep();
    changed();
  }

  async function follow(r: Kept) {
    let tries = 0;
    let state: Kept['state'] = r.state;
    while (kept.includes(r)) {
      const answer = await check(r.id, state === 'saving' && tries >= SAVING_TRIES).catch(() => null);
      if (!kept.includes(r)) return;
      if (answer === 'gone') {
        kept = kept.filter((x) => x !== r);
        keep();
        return changed();
      }
      if (answer) tries++;
      if (answer && answer !== state) {
        state = answer;
        tries = 0;
        // Something the rep has to know.
        if (answer === 'lost' || answer === 'no_notes') closed = false;
        set(r, answer);
      }
      if (state === 'ready' || state === 'no_notes' || state === 'lost' || (state === 'saved' && tries >= NOTES_TRIES)) return;
      await new Promise((again) => setTimeout(again, everyMs).unref());
    }
  }
  for (const r of kept) void follow(r);

  const find = (id: string) => kept.find((r) => r.id === id);
  return {
    began(r: Omit<Recording, 'startedAt'>): void {
      // Another part of the same call belongs with the first. Calls the rep was told about do not.
      kept = kept.filter((k) => k.state === 'saving' || k.state === 'lost' || (k.bookingId !== null && k.bookingId === r.bookingId));
      kept.push({ ...r, startedAt: now().toISOString(), state: 'recording', cutOff: false });
      keep();
    },

    over(id: string): void {
      const r = find(id);
      if (r?.state !== 'recording') return;
      closed = false;
      set(r, 'saving');
      void follow(r);
    },

    /** The rep said who a new prospect was. */
    named(id: string, name: string, bookingId: string): void {
      const r = find(id);
      if (!r) return;
      Object.assign(r, { name, bookingId });
      set(r, r.state);
    },

    /** What closing Prepwon would cut off. */
    unfinished: (): 'recording' | 'saving' | null => (kept.some((r) => r.state === 'recording') ? 'recording' : kept.some((r) => r.state === 'saving') ? 'saving' : null),

    /** The rep closed the window. What is still saving goes on. */
    close(): void {
      closed = true;
      kept = kept.filter((r) => r.state === 'recording' || r.state === 'saving' || r.state === 'saved');
      keep();
      changed();
    },

    view(): SavesView | null {
      const over = kept.filter((r) => r.state !== 'recording');
      if (closed || !over.length) return null;
      const calls = new Map<string, Kept[]>();
      for (const r of over) calls.set(r.bookingId ?? r.id, [...(calls.get(r.bookingId ?? r.id) ?? []), r]);
      const rows = [...calls.values()].map((parts) => {
        const last = parts.at(-1)!;
        const saved = parts.filter((r) => r.state !== 'lost');
        const state = parts.find((r) => r.state === 'saving')?.state ?? saved.at(-1)?.state ?? 'lost';
        const part = state !== 'saving' && saved.length > 0 && saved.length < parts.length;
        return { name: last.name, detail: when(parts[0]!.startedAt, now()), state: part ? `Part Lost, ${LABELS[state]}` : LABELS[state], bookingId: state === 'ready' ? last.bookingId : null, of: state };
      });
      const any = (state: SaveState) => rows.some((r) => r.of === state);
      const cut = over.some((r) => r.cutOff);
      const [heading, text] = any('saving')
        ? cut
          ? ['Prepwon Closed During A Recording', 'Prepwon is checking what was saved. Keep it open.']
          : ['Saving The Recording', 'Keep Prepwon open until this is done.']
        : any('lost')
          ? ["A Recording Wasn't Saved", "You can still type what was said on the call's report."]
          : any('no_notes')
            ? ['Recording Saved, No Notes', "Prepwon couldn't write notes from it. You can type what was said on the call's report."]
            : any('saved')
              ? ['Recording Saved', 'Your notes are being written.']
              : ['Your Notes Are Ready', cut ? 'Prepwon closed during this recording. What came before was saved.' : 'Prepwon wrote them from the recording.'];
      return { heading, text, rows: rows.map(({ of: _, ...row }) => row), going: any('saving') || any('saved') };
    },
  };
}
