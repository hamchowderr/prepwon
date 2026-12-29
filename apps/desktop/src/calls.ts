import { randomUUID } from 'node:crypto';

import type { SoundSource } from '@prepwon/domain';

import { detail, type NextCall, time } from './menu.ts';
import type { Meeting, Recall, Why } from './recall.ts';
import type { MeetingApp, Switch } from './settings.ts';

/** Picked in place of a booked call. */
export const NEW_PROSPECT = 'new';

/** Someone Recall reports this soon was in the call when recording began, so they were asked. */
const THERE_ALREADY_MS = 10_000;

/** Nothing tells when a talk with no meeting is over. After this long with no words, or this long in all, the rep is asked. */
const QUIET_MS = 10 * 60_000;
const LONG_MS = 60 * 60_000;

/**
 * `choosing` which call it is and how it is recorded, `asking` if that is okay, `recording` after a yes or `declined` after a no,
 * `stopped` when the recording ended by itself while the call goes on, then `naming` a new prospect.
 */
type Stage = 'choosing' | 'asking' | 'recording' | 'declined' | 'stopped' | 'naming';

export interface CallView {
  /** Another one means another call: what was typed for the last is dropped. */
  key: string;
  stage: Stage;
  /** Set when the rep started it, with no meeting noticed. */
  source: SoundSource | null;
  calls: { id: string; name: string; detail: string }[];
  pick: string | null;
  /** The call being recorded, as the rep knows it. */
  title: string;
  /** The first name of who the rep asks. Null when it isn't known. */
  who: string | null;
  /** A note goes in the meeting's chat too. */
  chatNote: boolean;
  /** It could not be posted. */
  noteFailed: boolean;
  /** Joined after the recording began, and still to be asked. */
  late: { name: string | null } | null;
  /** The internet is gone, so the recording is about to stop. */
  offline: boolean;
  /** It may have been left running: nobody spoke for a while, or it is long. */
  still: 'quiet' | 'long' | null;
  /** When and why the recording stopped by itself. */
  stopped: { at: string; why: Why } | null;
  /** Its parts go together by the prospect's name, so recording again needs one. */
  needsName: boolean;
  /** The rep can ask again after a no. */
  canAskAgain: boolean;
  /** The call whose questions show, once it is recorded or was refused. */
  live: string | null;
  busy: boolean;
  /** What went wrong, for the rep to read. */
  problem: string | null;
}

/** Null when it worked, or what to tell the rep. */
type Problem = string | null;

export interface CallDeps {
  recall: Promise<Pick<Recall, 'mayHear' | 'prepare' | 'record' | 'stop'> | null>;
  /** Today's calls, or null while they can't be read: offline, or signed out. */
  today(): Promise<NextCall[] | null>;
  token(id: string, bookingId: string | undefined, how: { chatNote: boolean; source?: SoundSource }): Promise<{ callId: string; uploadToken: string } | { problem: string }>;
  recordBy(bookingId: string, by: 'bot' | 'off'): Promise<Problem>;
  name(id: string, who: { name: string; email: string }): Promise<{ bookingId: string } | { problem: string }>;
  /** A recording began, or is over. */
  began(recording: { id: string; name: string; bookingId: string | null }): void;
  over(id: string): void;
  /** What the rep chose in setup. */
  choices(): Pick<Record<Switch, boolean>, 'remindToAsk' | 'chatNote'>;
  allowed(app: MeetingApp): boolean;
  watching(): boolean;
  changed(): void;
  againMs?: number;
  /** How often a recording the rep started is checked for being left on. */
  checkMs?: number;
  now?: () => number;
}

interface Current {
  /** Recall's id for it. One the rep started has its own until each recording gives it another. */
  meeting: string;
  /** Set when the rep started it, with no meeting noticed. */
  own: { source: SoundSource; key: string } | null;
  stage: Stage;
  calls: NextCall[];
  pick: string | null;
  busy: boolean;
  problem: string | null;
  /** The recording stopped. It can stop the moment it starts. */
  ended: boolean;
  /** Our own id for the recording of each pick: pressing Record again after a failure asks for the same one. */
  ids: Map<string, string>;
  /** What a new prospect was named during the call. */
  named: string | null;
  /** The rep pressed End Recording, so it does not stop by itself. */
  ending: boolean;
  stopped: { at: string; why: Why } | null;
  /** Lets this computer record the pick, once. */
  token: string | null;
  /** The pick's live call. It stays the same when it is recorded again. */
  callId: string | null;
  /** As chosen when the rep pressed Record. */
  remind: boolean;
  chatNote: boolean;
  noteFailed: boolean;
  /** When the recording began. Null until there is one. */
  since: number | null;
  /** Everyone heard of in the meeting, by Recall's number and by name: someone who rejoins gets a new number. */
  people: Set<string | number>;
  late: { name: string | null }[];
  /** A late joiner said no, so the recording is ending. */
  refused: boolean;
  /** When something was last said, and when the rep was last asked if it should go on. */
  heard: number;
  asked: number;
  still: 'quiet' | 'long' | null;
}

const FAILED = 'The recording could not start. Try again.';
/** Only a Mac asks its owner for this. */
const NO_SOUND = "Your Mac won't let Prepwon hear the call. In System Settings, open Privacy & Security and turn on Prepwon under Microphone and under Screen & System Audio Recording. Then quit Prepwon and open it again.";

/** What happens when a call opens on this computer, one call at a time. The rep decides; nothing is recorded by itself. */
export function createCalls(deps: CallDeps) {
  /** Open meetings, and whether their app is one the rep allowed. */
  const open = new Map<string, Meeting>();
  /** Meetings the rep has answered for, so each is asked about once. */
  const answered = new Set<string>();
  let current: Current | null = null;
  /** New prospects still to name, put aside because the next call opened. */
  const unnamed = new Set<Current>();
  let looking = false;
  let offline = false;
  const now = deps.now ?? (() => Date.now());

  function bringUp(meeting: string, calls: NextCall[], own: Current['own']) {
    if (current) unnamed.add(current);
    current = {
      meeting,
      own,
      stage: 'choosing',
      calls,
      pick: null,
      busy: false,
      problem: null,
      ended: false,
      ids: new Map(),
      named: null,
      ending: false,
      stopped: null,
      token: null,
      callId: null,
      remind: true,
      chatNote: false,
      noteFailed: false,
      since: null,
      people: new Set(),
      late: [],
      refused: false,
      heard: 0,
      asked: 0,
      still: null,
    };
  }

  const free = () => !current || current.stage === 'naming';
  /** One the rep started goes on until they say so. */
  const goesOn = (call: Current) => call.own !== null || open.has(call.meeting);

  /** Brings up the next open call nobody answered for yet. */
  async function next(): Promise<void> {
    if (looking || !free()) return;
    looking = true;
    try {
      for (;;) {
        const wanted = () => (deps.watching() ? [...open.values()].find((m) => !answered.has(m.id) && m.app && deps.allowed(m.app)) : undefined);
        if (!wanted()) return;
        const calls = await deps.today().catch(() => null);
        const meeting = wanted();
        if (!free()) return;
        if (meeting && calls) {
          bringUp(meeting.id, calls, null);
          return deps.changed();
        }
        await new Promise((again) => setTimeout(again, deps.againMs ?? 10_000).unref());
      }
    } finally {
      looking = false;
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

  /** Nothing more is recorded of this call. */
  function over(call: Current) {
    // Only a new prospect that was recorded has notes to put a name to.
    if (call.pick !== NEW_PROSPECT || call.since === null) return finish(call);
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

  /** Takes the bot off the call and gets leave to record it, before the rep asks: a yes then starts at once. */
  async function allow(call: Current, pick: string): Promise<Problem> {
    if (call.token) return null;
    const recall = await deps.recall;
    if (!recall) return FAILED;
    if (call.own && !(await recall.mayHear())) return NO_SOUND;
    const id = call.ids.get(pick) ?? randomUUID();
    call.ids.set(pick, id);
    const answer = await deps.token(id, pick === NEW_PROSPECT ? undefined : pick, { chatNote: call.chatNote, source: call.own?.source });
    if ('problem' in answer) return answer.problem;
    call.token = answer.uploadToken;
    call.callId = answer.callId;
    return null;
  }

  /** Null too when the call ended before recording could begin. */
  async function start(call: Current): Promise<Problem> {
    const recall = await deps.recall;
    if (!recall || !call.token) return FAILED;
    if (!goesOn(call)) return null;
    const { token } = call;
    // Good for one try.
    call.token = null;
    call.ended = false;
    call.refused = false;
    call.ending = false;
    call.noteFailed = false;
    call.late = [];
    call.still = null;
    if (call.own) call.meeting = await recall.prepare();
    await recall.record(call.meeting, token);
    call.since = call.heard = call.asked = now();
    call.stage = 'recording';
    call.stopped = null;
    deps.began({ id: call.ids.get(call.pick!)!, name: title(call), bookingId: call.pick === NEW_PROSPECT ? null : call.pick });
    return null;
  }

  /** After a press that may have started a recording: the call or the recording can be over by then. */
  function settle(call: Current) {
    if (call.stage === 'recording') {
      if (call.ended) stopped(call, null);
    } else if (!goesOn(call)) over(call);
  }

  async function stop(call: Current): Promise<boolean> {
    call.ending = true;
    const done = await press(
      call,
      async () => {
        await (await deps.recall)?.stop(call.meeting);
        return null;
      },
      'The recording could not be stopped. Try again.',
    );
    if (!done) call.ending = false;
    return done;
  }

  function stopped(call: Current, why: Why) {
    deps.over(call.ids.get(call.pick!)!);
    // That recording is done. Another one of this call is a new one.
    if (call.pick !== NEW_PROSPECT) call.ids.delete(call.pick!);
    call.late = [];
    call.still = null;
    if (!goesOn(call) || (call.ending && !call.refused)) return over(call);
    call.stage = call.refused ? 'declined' : 'stopped';
    call.stopped = call.refused ? null : { at: time(new Date(now())), why };
    call.problem = null;
    deps.changed();
  }

  const title = (call: Current) => call.named ?? call.calls.find((c) => c.bookingId === call.pick)?.name ?? 'A New Prospect';

  /** Asks about a recording that may have been left on. */
  function check() {
    const call = current;
    if (!call?.own || call.stage !== 'recording' || call.busy || call.still) return;
    const quiet = now() - Math.max(call.heard, call.asked) >= QUIET_MS;
    if (!quiet && now() - call.asked < LONG_MS) return;
    call.still = quiet ? 'quiet' : 'long';
    deps.changed();
  }
  setInterval(check, deps.checkMs ?? 30_000).unref();

  return {
    view(): CallView | null {
      if (!current) return null;
      const { meeting, own, stage, still, calls, pick, busy, problem, ids, chatNote, noteFailed, late, since, callId, stopped } = current;
      const picked = calls.find((c) => c.bookingId === pick);
      const today = new Date();
      return {
        key: ids.get(NEW_PROSPECT) ?? own?.key ?? meeting,
        stage,
        source: own?.source ?? null,
        calls: calls.map((c) => ({ id: c.bookingId, name: c.name, detail: detail(c, today) })),
        pick,
        title: title(current),
        who: picked?.person?.split(/\s+/)[0] ?? null,
        chatNote,
        noteFailed,
        late: late[0] ?? null,
        offline: offline && stage === 'recording',
        still,
        stopped,
        needsName: stage === 'stopped' && pick === NEW_PROSPECT,
        // A second recording needs a booking to belong to.
        canAskAgain: pick !== NEW_PROSPECT || since === null,
        live: stage === 'recording' || stage === 'declined' || stage === 'stopped' ? callId : null,
        busy,
        problem,
      };
    },

    /** The rep starts one Recall can't notice. With a call already up, that one stays. */
    async startMyself(source: SoundSource): Promise<void> {
      if (!free()) return;
      const calls = await deps.today().catch(() => null);
      if (!free()) return;
      const key = randomUUID();
      bringUp(key, calls ?? [], { source, key });
      if (!calls) current!.problem = "Today's calls didn't load. Check your internet.";
      deps.changed();
    },

    /** No meeting is open here, and nothing waits for the rep. */
    quiet: (): boolean => !current && open.size === 0,

    /** Something was said in the call being recorded. */
    heard(): void {
      if (!current) return;
      current.heard = now();
      if (current.still === 'quiet') {
        current.still = null;
        deps.changed();
      }
    },

    /** It was not left on by mistake. */
    keep(): void {
      if (!current?.still) return;
      current.still = null;
      current.asked = now();
      deps.changed();
    },

    opened(meeting: Meeting): void {
      // What is known of it only grows.
      const known = open.has(meeting.id);
      open.set(meeting.id, { id: meeting.id, app: meeting.app ?? open.get(meeting.id)?.app ?? null });
      // Recall's program started again and found the call, perhaps under another id.
      if (!known && current?.stage === 'stopped' && !current.own && current.stopped?.why === 'program' && open.get(current.meeting)?.app === meeting.app) current.meeting = meeting.id;
      void next();
    },

    closed(id: string): void {
      open.delete(id);
      answered.delete(id);
      if (current?.meeting !== id) return;
      // Recall ends a recording itself, and says so.
      if (!current.busy && current.stage !== 'recording' && current.stage !== 'naming') over(current);
    },

    ended(id: string, why: Why = null): void {
      if (current?.meeting !== id) return;
      current.ended = true;
      if (current.stage === 'recording') stopped(current, why);
    },

    online(is: boolean): void {
      offline = !is;
      deps.changed();
    },

    joined(id: string, who: { id: number; name: string | null }): void {
      const call = current;
      if (call?.meeting !== id) return;
      const known = call.people.has(who.id) || (who.name !== null && call.people.has(who.name));
      call.people.add(who.id);
      if (who.name) call.people.add(who.name);
      if (known || call.stage !== 'recording' || !call.remind || now() - call.since! < THERE_ALREADY_MS) return;
      call.late.push({ name: who.name });
      deps.changed();
    },

    noteFailed(id: string): void {
      if (current?.meeting !== id) return;
      current.noteFailed = true;
      deps.changed();
    },

    /** The rep stopped watching, or started again. A recording goes on. */
    watchingChanged(): void {
      if (!deps.watching() && current?.stage === 'choosing' && !current.own && !current.busy) {
        clear();
      } else void next();
    },

    pick(id: string): void {
      if (current?.stage !== 'choosing' || current.busy) return;
      if (id !== NEW_PROSPECT && !current.calls.some((c) => c.bookingId === id)) return;
      if (current.pick !== id) current.token = null;
      current.pick = id;
      current.problem = null;
      deps.changed();
    },

    async record(): Promise<void> {
      const call = current;
      const pick = call?.pick;
      if (call?.stage !== 'choosing' || !pick || call.busy) return;
      // No meeting shows the other side a sign that it records, so asking can't be turned off.
      const { remindToAsk, chatNote } = call.own ? { remindToAsk: true, chatNote: false } : deps.choices();
      call.remind = remindToAsk;
      call.chatNote = chatNote;
      await press(
        call,
        async () => {
          const problem = await allow(call, pick);
          if (problem || !remindToAsk) return problem ?? start(call);
          call.stage = 'asking';
          return null;
        },
        FAILED,
      );
      settle(call);
    },

    /** What the prospect said to being recorded. */
    async answer(yes: boolean): Promise<void> {
      const call = current;
      const pick = call?.pick;
      if (call?.stage !== 'asking' || !pick || call.busy) return;
      if (yes) {
        await press(call, async () => (await allow(call, pick)) ?? start(call), FAILED);
        return settle(call);
      }
      call.stage = 'declined';
      // Asking again sets the call back to this computer.
      call.token = null;
      // So the card says so. The bot is already off, so nothing records it when this fails.
      const save = async () => (pick === NEW_PROSPECT ? null : deps.recordBy(pick, 'off').then(() => null, () => null));
      await press(call, save, FAILED);
      settle(call);
    },

    /** What someone who joined late said. After a no, nothing more is recorded. */
    async lateAnswer(yes: boolean): Promise<void> {
      const call = current;
      if (call?.stage !== 'recording' || !call.late.length || call.busy) return;
      if (yes) {
        call.late.shift();
        return deps.changed();
      }
      call.refused = true;
      if (!(await stop(call))) call.refused = false;
    },

    askAgain(): void {
      if (current?.stage !== 'declined' || current.busy || (current.pick === NEW_PROSPECT && current.since !== null)) return;
      current.stage = 'asking';
      current.problem = null;
      deps.changed();
    },

    /** Goes on recording a call whose recording stopped. A new prospect needs a name first. */
    async startAgain(who = ''): Promise<void> {
      const call = current;
      if (call?.stage !== 'stopped' || call.busy) return;
      await press(
        call,
        async () => {
          if (call.pick === NEW_PROSPECT) {
            if (!who.trim()) return 'Add their name first.';
            const saved = await deps.name(call.ids.get(NEW_PROSPECT)!, { name: who, email: '' });
            if ('problem' in saved) return saved.problem;
            call.named = who.trim();
            call.pick = saved.bookingId;
            call.ids.delete(NEW_PROSPECT);
          }
          return (await allow(call, call.pick!)) ?? start(call);
        },
        FAILED,
      );
      settle(call);
    },

    /** The rep is done with a call that isn't recorded. */
    done(): void {
      if ((current?.stage === 'declined' || current?.stage === 'stopped') && !current.busy) over(current);
    },

    /** The bot records it, or nothing does. */
    async leave(by: 'bot' | 'off'): Promise<void> {
      const call = current;
      const pick = call?.pick;
      if (call?.stage !== 'choosing' || !pick || (by === 'bot' && pick === NEW_PROSPECT)) return;
      // A new prospect has no bot to call off.
      const done = pick === NEW_PROSPECT || (await press(call, () => deps.recordBy(pick, by), "That didn't work. Try again."));
      if (done || !goesOn(call)) finish(call);
    },

    notSales(): void {
      if (current?.stage === 'choosing' && !current.busy) finish(current);
    },

    async stop(): Promise<void> {
      const call = current;
      if (call?.stage === 'recording') await stop(call);
    },

    /** Says who a new prospect was, or nothing for later. */
    async name(who: { name: string; email: string } | null): Promise<void> {
      const call = current;
      if (call?.stage !== 'naming') return;
      const save = async () => {
        const saved = await deps.name(call.ids.get(NEW_PROSPECT)!, who!);
        return 'problem' in saved ? saved.problem : null;
      };
      if (!who || (await press(call, save, "That didn't save. Try again."))) finish(call);
    },
  };
}
