import { randomUUID } from 'node:crypto';

import { type NextCall, when } from './menu.ts';
import type { Meeting, Recall } from './recall.ts';
import type { MeetingApp } from './settings.ts';

/** Picked in place of a booked call. */
export const NEW_PROSPECT = 'new';

/** `choosing` which call it is and how it is recorded, `recording`, then `naming` a new prospect. */
type Stage = 'choosing' | 'recording' | 'naming';

export interface CallView {
  /** Another one means another call: what was typed for the last is dropped. */
  key: string;
  stage: Stage;
  calls: { id: string; name: string; detail: string }[];
  pick: string | null;
  /** The call being recorded, as the rep knows it. */
  title: string;
  busy: boolean;
  /** What went wrong, for the rep to read. */
  problem: string | null;
}

/** Null when it worked, or what to tell the rep. */
type Problem = string | null;

export interface CallDeps {
  recall: Promise<Pick<Recall, 'record' | 'stop'> | null>;
  /** Today's calls, or null while they can't be read: offline, or signed out. */
  today(): Promise<NextCall[] | null>;
  token(id: string, bookingId?: string): Promise<{ uploadToken: string } | { problem: string }>;
  recordBy(bookingId: string, by: 'bot' | 'off'): Promise<Problem>;
  name(id: string, who: { name: string; email: string }): Promise<Problem>;
  allowed(app: MeetingApp): boolean;
  watching(): boolean;
  changed(): void;
  againMs?: number;
}

interface Current {
  meeting: string;
  stage: Stage;
  calls: NextCall[];
  pick: string | null;
  busy: boolean;
  problem: string | null;
  /** The recording stopped. It can stop the moment it starts. */
  ended: boolean;
  /** Our own id for the recording of each pick: pressing Record again after a failure asks for the same one. */
  ids: Map<string, string>;
}

const FAILED = 'The recording could not start. Try again.';

/** What happens when a call opens on this computer, one call at a time. The rep decides; nothing is recorded by itself. */
export function createCalls(deps: CallDeps) {
  /** Open meetings, and whether their app is one the rep allowed. */
  const open = new Map<string, Meeting>();
  /** Meetings the rep has answered for, so each is asked about once. */
  const answered = new Set<string>();
  let current: Current | null = null;
  /** New prospects still to name, put aside because the next call opened. */
  const unnamed = new Set<Current>();
  let asking = false;

  /** Brings up the next open call nobody answered for yet. */
  async function next(): Promise<void> {
    const free = () => !current || current.stage === 'naming';
    if (asking || !free()) return;
    asking = true;
    try {
      for (;;) {
        const wanted = () => (deps.watching() ? [...open.values()].find((m) => !answered.has(m.id) && m.app && deps.allowed(m.app)) : undefined);
        if (!wanted()) return;
        const calls = await deps.today().catch(() => null);
        const meeting = wanted();
        if (!free()) return;
        if (meeting && calls) {
          if (current) unnamed.add(current);
          current = { meeting: meeting.id, stage: 'choosing', calls, pick: null, busy: false, problem: null, ended: false, ids: new Map() };
          return deps.changed();
        }
        await new Promise((again) => setTimeout(again, deps.againMs ?? 10_000).unref());
      }
    } finally {
      asking = false;
    }
  }

  /** The rep has nothing left to do for this call. */
  function finish(call: Current) {
    unnamed.delete(call);
    if (open.has(call.meeting)) answered.add(call.meeting);
    if (current === call) clear();
  }

  function clear() {
    current = [...unnamed].at(-1) ?? null;
    if (current) unnamed.delete(current);
    deps.changed();
    void next();
  }

  function recorded(call: Current) {
    if (call.pick !== NEW_PROSPECT) return finish(call);
    if (open.has(call.meeting)) answered.add(call.meeting);
    call.stage = 'naming';
    call.problem = null;
    deps.changed();
  }

  /** Runs one press at a time, and shows what went wrong. */
  async function press(call: Current, run: () => Promise<Problem>, failed: string): Promise<boolean> {
    if (call.busy) return false;
    call.busy = true;
    call.problem = null;
    deps.changed();
    const problem = await run().catch(() => failed);
    call.busy = false;
    call.problem = problem;
    deps.changed();
    return problem === null;
  }

  /** Null too when the call ended before recording could begin. */
  async function record(call: Current, pick: string): Promise<Problem> {
    const recall = await deps.recall;
    if (!recall) return FAILED;
    const id = call.ids.get(pick) ?? randomUUID();
    call.ids.set(pick, id);
    const answer = await deps.token(id, pick === NEW_PROSPECT ? undefined : pick);
    if ('problem' in answer) return answer.problem;
    if (!open.has(call.meeting)) return null;
    await recall.record(call.meeting, answer.uploadToken);
    call.stage = 'recording';
    return null;
  }

  return {
    view(): CallView | null {
      if (!current) return null;
      const { meeting, stage, calls, pick, busy, problem, ids } = current;
      const now = new Date();
      return {
        key: ids.get(NEW_PROSPECT) ?? meeting,
        stage,
        calls: calls.map((c) => ({ id: c.bookingId, name: c.name, detail: [c.person, when(c.startsAt, now)].filter(Boolean).join(', ') })),
        pick,
        title: calls.find((c) => c.bookingId === pick)?.name ?? 'A New Prospect',
        busy,
        problem,
      };
    },

    opened(meeting: Meeting): void {
      // What is known of it only grows.
      open.set(meeting.id, { id: meeting.id, app: meeting.app ?? open.get(meeting.id)?.app ?? null });
      void next();
    },

    closed(id: string): void {
      open.delete(id);
      answered.delete(id);
      if (current?.meeting !== id) return;
      if (current.stage === 'choosing' && !current.busy) finish(current);
      // Recall ends the recording itself, and says so.
    },

    ended(id: string): void {
      if (current?.meeting !== id) return;
      current.ended = true;
      if (current.stage === 'recording') recorded(current);
    },

    /** The rep stopped watching, or started again. A recording goes on. */
    watchingChanged(): void {
      if (!deps.watching() && current?.stage === 'choosing' && !current.busy) {
        clear();
      } else void next();
    },

    pick(id: string): void {
      if (current?.stage !== 'choosing' || current.busy) return;
      if (id !== NEW_PROSPECT && !current.calls.some((c) => c.bookingId === id)) return;
      current.pick = id;
      current.problem = null;
      deps.changed();
    },

    async record(): Promise<void> {
      const call = current;
      const pick = call?.pick;
      if (call?.stage !== 'choosing' || !pick) return;
      call.ended = false;
      await press(call, () => record(call, pick), FAILED);
      if (call.stage === ('recording' as Stage)) {
        if (call.ended) recorded(call);
      } else if (!open.has(call.meeting)) finish(call);
    },

    /** The bot records it, or nothing does. */
    async leave(by: 'bot' | 'off'): Promise<void> {
      const call = current;
      const pick = call?.pick;
      if (call?.stage !== 'choosing' || !pick || (by === 'bot' && pick === NEW_PROSPECT)) return;
      // A new prospect has no bot to call off.
      const done = pick === NEW_PROSPECT || (await press(call, () => deps.recordBy(pick, by), "That didn't work. Try again."));
      if (done || !open.has(call.meeting)) finish(call);
    },

    notSales(): void {
      if (current?.stage === 'choosing' && !current.busy) finish(current);
    },

    async stop(): Promise<void> {
      const call = current;
      if (call?.stage !== 'recording') return;
      await press(
        call,
        async () => {
          await (await deps.recall)?.stop(call.meeting);
          return null;
        },
        'The recording could not be stopped. Try again.',
      );
    },

    /** Says who a new prospect was, or nothing for later. */
    async name(who: { name: string; email: string } | null): Promise<void> {
      const call = current;
      if (call?.stage !== 'naming') return;
      if (!who || (await press(call, () => deps.name(call.ids.get(NEW_PROSPECT)!, who), "That didn't save. Try again."))) finish(call);
    },
  };
}
