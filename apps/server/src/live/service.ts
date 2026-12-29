import { createHash, timingSafeEqual } from 'node:crypto';

import type { Row } from '@libsql/client';
import { answerStore, confirmStore, type ControlDb, lastCallFor } from '@prepwon/db';
import { applyExtraction, applySpeech, type CallState, type CapacityUnit, confirmedLines, fixGain, funnelNumbersFor, isRep, matchIndustry, minutesBooked, minutesLeft, newCall, NOTHING_CONFIRMED, type Offer, openingLines, recapLines, type ReportQuestions, type SaidFunnel, type SoundSource, type SpeechEvent, type TeamAnswers, TRIED_BEFORE, unitOf, type UsualValues, type Values, WHO_ELSE, whoSpoke, yearly } from '@prepwon/domain';
import type { Utterance } from '@prepwon/meetings';

import { openingStore } from '../company/opening.ts';
import type { FindPlaybook, Report } from '../report/build.ts';
import type { Extractor } from './extract.ts';

/**
 * A call being listened to. 'booking': a booked call (`calls`), by its bot or a rep's computer.
 * 'calendar': a rep's own call, by a calendar event's bot (`calendar_bots`) or a computer
 * recording started before its booking was known (`desktop_recordings`).
 */
export interface LiveCallRef {
  source: 'booking' | 'calendar';
  /** SHA-256 (hex) of the secret in each transcript webhook URL made for this call. */
  hookSecrets: string[];
  /** The rep whose call it is; null for a booking. */
  userId: string | null;
  bookingId: string | null;
}

/** What the rep's view needs besides the call: the org's priced services and the playbook's usual numbers. */
export interface LiveContext {
  offers: Offer[];
  estimates: UsualValues | null;
  /** The org's own answers to pushbacks. */
  answers: TeamAnswers;
  /** Minutes left of the booked time now; null when the calendar gave no end. */
  left: () => number | null;
  /** Minutes the meeting was booked for; null when the calendar gave no start or end. */
  booked: number | null;
  /** Years in business, from the booking's report. */
  years: number | null;
  /** The booking's report, for a rep who asks its questions alone. */
  report: ReportQuestions | null;
}

export interface LiveDeps {
  control: ControlDb;
  extract: Extractor;
  /** The org's playbook and services; without it the view has no offers or estimates. */
  findPlaybook?: FindPlaybook;
  /** Quiet time after a line before the model reads the new lines. Default 1200 ms. */
  debounceMs?: number;
  now?: () => Date;
}

type Listener = (state: CallState) => void;

type Entry = { chain: Promise<unknown>; timer: ReturnType<typeof setTimeout> | null; running: Promise<void> | null; listeners: Set<Listener> };

const secrets = (...rows: Row[]) => rows.flatMap((r) => (typeof r.hook_secret === 'string' ? [r.hook_secret] : []));

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

export const EXTRACTION_FAILED = 'The numbers missed an update. They catch up on the next line.';

/**
 * Live calls, kept in each org's `live_calls` table. Changes to one call run one
 * at a time in arrival order; the model reads new lines after a quiet moment, one
 * pass at a time, and lines that arrive meanwhile wait for the next pass.
 */
export function liveCalls(deps: LiveDeps) {
  const entries = new Map<string, Entry>();
  const now = deps.now ?? (() => new Date());
  const entry = (orgId: string, callId: string) => {
    const key = `${orgId}/${callId}`;
    let e = entries.get(key);
    if (!e) entries.set(key, (e = { chain: Promise.resolve(), timer: null, running: null, listeners: new Set() }));
    return e;
  };

  async function find(orgId: string, callId: string): Promise<LiveCallRef | null> {
    const db = await deps.control.openOrgDb(orgId);
    const call = (await db.execute({ sql: 'SELECT booking_id, hook_secret FROM calls WHERE id = ?', args: [callId] })).rows[0];
    if (call) {
      const recorded = await db.execute({ sql: 'SELECT hook_secret FROM desktop_recordings WHERE booking_id = ?', args: [call.booking_id!] });
      return { source: 'booking', hookSecrets: secrets(call, ...recorded.rows), userId: null, bookingId: call.booking_id as string };
    }
    const bot = (
      await db.execute({
        sql: 'SELECT b.hook_secret, c.user_id FROM calendar_bots b LEFT JOIN calendars c ON c.id = b.calendar_id WHERE b.id = ?',
        args: [callId],
      })
    ).rows[0];
    if (!bot) {
      const r = (await db.execute({ sql: 'SELECT hook_secret, user_id, booking_id FROM desktop_recordings WHERE id = ?', args: [callId] })).rows[0];
      return r ? { source: 'calendar', hookSecrets: secrets(r), userId: String(r.user_id), bookingId: (r.booking_id as string | null) ?? null } : null;
    }
    return { source: 'calendar', hookSecrets: secrets(bot), userId: (bot.user_id as string | null) ?? null, bookingId: null };
  }

  async function reportOf(orgId: string, bookingId: string): Promise<Report | null> {
    const db = await deps.control.openOrgDb(orgId);
    const r = (await db.execute({ sql: 'SELECT content FROM reports WHERE booking_id = ?', args: [bookingId] })).rows[0];
    return r?.content ? (JSON.parse(r.content as string) as Report) : null;
  }

  /** The booking a calendar event's bot belongs to, if any. */
  async function bookingOfEvent(orgId: string, callId: string): Promise<string | null> {
    const db = await deps.control.openOrgDb(orgId);
    const r = (await db.execute({ sql: 'SELECT booking_id FROM calendar_bots WHERE id = ?', args: [callId] })).rows[0];
    return (r?.booking_id as string | null | undefined) ?? null;
  }

  /** When the meeting is booked to start and end, from the calendar event the call or its booking came from. */
  async function timesOf(orgId: string, callId: string, ref: LiveCallRef): Promise<{ startsAt: string | null; endsAt: string | null }> {
    const db = await deps.control.openOrgDb(orgId);
    const r = (await db.execute({ sql: 'SELECT starts_at, ends_at FROM calendar_bots WHERE (id = ? OR booking_id = ?) AND ends_at IS NOT NULL ORDER BY updated_at DESC LIMIT 1', args: [callId, ref.bookingId] })).rows[0];
    return { startsAt: (r?.starts_at as string | undefined) ?? null, endsAt: (r?.ends_at as string | undefined) ?? null };
  }

  /** A new call's state: the rep's name from their account, the prospect's from the booking, and their industry's unit from the report. */
  async function fresh(orgId: string, callId: string, ref: LiveCallRef): Promise<CallState> {
    let repName: string | null = null;
    let prospect: string | null = null;
    let unit: CapacityUnit | null = null;
    const bookingId = ref.bookingId ?? (await bookingOfEvent(orgId, callId));
    const report = bookingId ? await reportOf(orgId, bookingId) : null;
    if (ref.userId) {
      const u = (await deps.control.client.execute({ sql: 'SELECT name FROM auth_user WHERE id = ?', args: [ref.userId] })).rows[0];
      repName = (u?.name as string | undefined) || null;
    }
    if (ref.bookingId) {
      const db = await deps.control.openOrgDb(orgId);
      const b = (await db.execute({ sql: 'SELECT payload FROM bookings WHERE id = ?', args: [ref.bookingId] })).rows[0];
      prospect = b ? ((JSON.parse(b.payload as string) as { prospectName?: string }).prospectName ?? null) : null;
      const match = matchIndustry(report?.industry ?? null);
      unit = match && unitOf(match);
    }
    // What they said on an earlier call still counts, so the coach does not ask for it again.
    const last = bookingId ? await lastCallFor(await deps.control.openOrgDb(orgId), bookingId) : null;
    const said: CallState['said'] = Object.fromEntries((last?.numbers ?? []).map((n) => [n.key, { value: n.value, quote: n.quote, at: 0 }]));
    const answerTo = (ask: string) => last?.answered.find((a) => a.question === ask)?.answer;
    const told = answerTo(WHO_ELSE.ask);
    const tried = answerTo(TRIED_BEFORE.ask);
    const funnel: SaidFunnel = Object.fromEntries(Object.entries(last?.funnel ?? {}).map(([k, v]) => [k, { ...v, at: 0 }]));
    const orgDb = await deps.control.openOrgDb(orgId);
    const before = bookingId ? await confirmStore(orgDb).read(bookingId) : NOTHING_CONFIRMED;
    // The newest count they gave. It has no quote, because the rep noted it and nothing recorded the words.
    if (before.enquiries) {
      const { count, per } = before.enquiries;
      funnel.enquiries = { value: count, per, quote: '', at: 0 };
      said.leads = { value: yearly(count, per, funnel), quote: '', at: 0 };
    }
    const opening = openingLines(await openingStore(orgDb).get()).filter((l) => l.key !== 'booked' || !before.ticked.includes('booked'));
    return { ...newCall({ repName, prospect, unit, likely: report?.pushbacks, better: report?.better, opening, confirmed: confirmedLines(before), recap: recapLines(last?.heard) }), said, funnel, decider: told ? { role: null, quote: told, at: 0 } : null, tried: tried ? { quote: tried, at: 0 } : null, afterYes: last?.afterYes ?? [] };
  }

  async function read(orgId: string, callId: string): Promise<CallState | null> {
    const db = await deps.control.openOrgDb(orgId);
    const r = (await db.execute({ sql: 'SELECT state FROM live_calls WHERE id = ?', args: [callId] })).rows[0];
    return r ? (JSON.parse(r.state as string) as CallState) : null;
  }

  /** Applies one change to a call, after every earlier change to it, then tells its listeners. */
  function update(orgId: string, callId: string, ref: LiveCallRef, change: (s: CallState) => CallState): Promise<CallState> {
    const e = entry(orgId, callId);
    const run = e.chain.then(async () => {
      const before = (await read(orgId, callId)) ?? (await fresh(orgId, callId, ref));
      const after = change(before);
      const at = now().toISOString();
      const db = await deps.control.openOrgDb(orgId);
      await db.execute({
        sql: `INSERT INTO live_calls (id, source, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
              ON CONFLICT (id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`,
        args: [callId, ref.source, JSON.stringify(after), at, at],
      });
      for (const l of e.listeners) l(after);
      return after;
    });
    e.chain = run.catch(() => {});
    return run;
  }

  /** One model pass over the lines not read yet; runs again if more arrived meanwhile. */
  async function extract(orgId: string, callId: string, ref: LiveCallRef): Promise<void> {
    const e = entry(orgId, callId);
    if (e.running) {
      await e.running;
      return extract(orgId, callId, ref);
    }
    const s = await read(orgId, callId);
    if (!s || s.transcript.length <= s.extractedTo) return;
    const to = s.transcript.length;
    e.running = (async () => {
      try {
        const x = await deps.extract(s, to);
        await update(orgId, callId, ref, (cur) => applyExtraction(cur, x, to));
      } catch (error) {
        console.warn(`[LIVE] extraction failed for ${callId}: ${error instanceof Error ? error.message : String(error)}`);
        await update(orgId, callId, ref, (cur) => ({ ...cur, error: EXTRACTION_FAILED }));
      }
    })().finally(() => {
      e.running = null;
    });
    await e.running;
  }

  function schedule(orgId: string, callId: string, ref: LiveCallRef) {
    const e = entry(orgId, callId);
    if (e.timer) clearTimeout(e.timer);
    e.timer = setTimeout(() => {
      e.timer = null;
      void extract(orgId, callId, ref).catch(() => {});
    }, deps.debounceMs ?? 1200);
  }

  return {
    find,

    /** Whether `token` is one of the call's transcript webhook secrets. */
    checkHook(ref: LiveCallRef, token: string): boolean {
      if (!token) return false;
      const a = Buffer.from(sha256(token));
      return ref.hookSecrets.some((secret) => {
        const b = Buffer.from(secret);
        return a.length === b.length && timingSafeEqual(new Uint8Array(a), new Uint8Array(b));
      });
    },

    /** The call's state; a call whose bot has heard nothing yet starts empty. */
    async state(orgId: string, callId: string, ref: LiveCallRef): Promise<CallState> {
      await entry(orgId, callId).chain;
      return (await read(orgId, callId)) ?? (await fresh(orgId, callId, ref));
    },

    /** A finalized line: shown at once, read by the model after a quiet moment. */
    async line(orgId: string, callId: string, ref: LiveCallRef, u: Utterance, source?: SoundSource): Promise<CallState> {
      const s = await update(orgId, callId, ref, (cur) => {
        const { speaker, isHost } = source ? whoSpoke(u, source, cur.repName, cur.prospect) : u;
        return { ...cur, transcript: [...cur.transcript, { speaker, text: u.text, at: u.at, rep: source ? isHost : isRep({ name: speaker, isHost }, cur.repName) }] };
      });
      schedule(orgId, callId, ref);
      return s;
    },

    /** A speech event: talk time only. */
    speech(orgId: string, callId: string, ref: LiveCallRef, ev: SpeechEvent): Promise<CallState> {
      return update(orgId, callId, ref, (cur) => ({ ...cur, talk: applySpeech(cur.talk, ev), talkAt: Math.max(cur.talkAt, ev.at) }));
    },

    showMath(orgId: string, callId: string, ref: LiveCallRef, show: boolean): Promise<CallState> {
      return update(orgId, callId, ref, (cur) => ({ ...cur, showMath: show }));
    },

    showBetter(orgId: string, callId: string, ref: LiveCallRef, show: boolean): Promise<CallState> {
      return update(orgId, callId, ref, (cur) => ({ ...cur, showBetter: show }));
    },

    /** Runs the pending model pass now instead of after the quiet moment, and waits for it. */
    async flush(orgId: string, callId: string, ref: LiveCallRef): Promise<void> {
      const e = entry(orgId, callId);
      if (e.timer) {
        clearTimeout(e.timer);
        e.timer = null;
      }
      await e.chain;
      await extract(orgId, callId, ref);
    },

    /** Calls `listener` with each new state until the returned function is called. */
    subscribe(orgId: string, callId: string, listener: Listener): () => void {
      const e = entry(orgId, callId);
      e.listeners.add(listener);
      return () => e.listeners.delete(listener);
    },

    /** The org's priced services as offers, its own answers to pushbacks, and the playbook's numbers for a booking's researched industry. */
    async context(orgId: string, callId: string, ref: LiveCallRef): Promise<LiveContext> {
      const { startsAt, endsAt } = await timesOf(orgId, callId, ref);
      const booked = minutesBooked(startsAt, endsAt);
      const left = () => minutesLeft(endsAt, now());
      const answers = await answerStore(await deps.control.openOrgDb(orgId)).answers();
      const report = ref.bookingId ? await reportOf(orgId, ref.bookingId) : null;
      if (!deps.findPlaybook) return { offers: [], estimates: null, years: null, answers, left, booked, report };
      const industry = report?.industry ?? null;
      const years = report?.yearsInBusiness ?? null;
      const { playbook, services } = await deps.findPlaybook(orgId, industry, { variant: report?.variant ?? null });
      const numbers = playbook?.templateId ? funnelNumbersFor(playbook.templateId, playbook.kind ?? null) : null;
      const offers: Offer[] = services.flatMap((sv) =>
        sv.price === null && sv.monthly == null ? [] : [{ id: sv.id, name: sv.name, lever: sv.lever, stage: sv.stage, price: sv.price, monthly: sv.monthly, value: (v: Values, said) => fixGain(v, sv, { said, numbers, years, lift: playbook?.lifts?.[sv.lever] }) }],
      );
      // Industry numbers only for a booking: a calendar event has no research behind it.
      return { offers, estimates: industry ? (playbook?.values ?? null) : null, years, answers, left, booked, report };
    },
  };
}

export type LiveCalls = ReturnType<typeof liveCalls>;
