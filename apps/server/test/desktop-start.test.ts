/** A rep's desktop app asks to record a call: who gets a token, one recording per press, and live speech from it. */
import { randomUUID } from 'node:crypto';

import type { ControlDb } from '@prepwon/db';
import type { CreateSdkUploadInput } from '@prepwon/meetings';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ServerDeps } from '../src/app.ts';
import { CHAT_NOTE } from '../src/desktop/start.ts';
import { desktopRecordings } from '../src/desktop/recordings.ts';
import { type LiveCalls, liveCalls } from '../src/live/service.ts';
import { usageMeter } from '../src/usage/caps.ts';
import { PUBLIC_URL, signIn, testServer, tick } from './helpers.ts';

afterEach(() => void vi.restoreAllMocks());

const LIMITS = { bot_minutes: 60, research_runs: null, model_tokens: null, practice_minutes: null };

async function setup(recall = true, recordBy?: ServerDeps['recordBy']) {
  const made: CreateSdkUploadInput[] = [];
  const uploads = {
    createSdkUpload: vi.fn(async (input: CreateSdkUploadInput) => {
      await tick();
      const n = made.push(input);
      return { id: `up-${n}`, upload_token: `token-${n}`, recording_id: null };
    }),
    getSdkUpload: vi.fn(async (id: string) => ({ id, upload_token: id.replace('up', 'token'), recording_id: null })),
  };
  let live!: LiveCalls;
  const server = await testServer({
    desktop: recall ? uploads : null,
    recordBy,
    usage: (control) => usageMeter({ control, defaults: LIMITS }),
    live: (control: ControlDb) => (live = liveCalls({ control, extract: async () => ({}) as never, debounceMs: 60_000 })),
  });
  const org = await server.control.createOrg({ name: 'Acme Automation', website: 'https://acme.test' });
  const other = await server.control.createOrg({ name: 'Other Co', website: 'https://other.test' });
  const rep = await signIn(server, 'sam@acme.test');
  const mate = await signIn(server, 'kim@acme.test');
  const stranger = await signIn(server, 'lee@other.test');
  await server.control.addMember(org.id, rep.userId, 'member');
  await server.control.addMember(org.id, mate.userId, 'member');
  await server.control.addMember(other.id, stranger.userId, 'owner');
  const db = await server.control.openOrgDb(org.id);
  await db.execute(`INSERT INTO bookings (id, created_at, payload) VALUES ('bk1', '2026-12-29', '{"prospectName":"Dana Owner"}')`);
  const record = async (who: { cookie: string } | null, body: unknown, orgId = org.id) => {
    const res = await server.handlers.startRecording(
      new Request(`${PUBLIC_URL}/orgs/${orgId}/recordings`, { method: 'POST', headers: { 'content-type': 'application/json', ...(who && { cookie: who.cookie }) }, body: JSON.stringify(body) }),
      orgId,
    );
    return { status: res.status, body: (await res.json()) as Record<string, string> };
  };
  const name = async (who: { cookie: string }, id: string, body: unknown) => {
    const res = await server.handlers.nameRecording(
      new Request(`${PUBLIC_URL}/x`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: who.cookie }, body: JSON.stringify(body) }),
      org.id,
      id,
    );
    return { status: res.status, body: (await res.json()) as Record<string, string> };
  };
  /** Sends one line to the address given to Recall for the nth upload. */
  const say = (n: number, text: string, token?: string, participant: object = { id: 2, name: 'Dana Owner', is_host: false }) => {
    const url = new URL(made[n]!.transcriptWebhookUrl);
    if (token) url.searchParams.set('token', token);
    const callId = url.pathname.split('/').at(-2)!;
    const line = { event: 'transcript.data', data: { data: { participant, words: [{ text, start_timestamp: { relative: 1 } }] } } };
    return server.handlers.transcript(new Request(url, { method: 'POST', body: JSON.stringify(line) }), org.id, callId);
  };
  const heard = async (callId: string) => (await live.state(org.id, callId, (await live.find(org.id, callId))!)).transcript.map((u) => u.text);
  const view = async (who: { cookie: string }, callId: string) =>
    (await server.handlers.call(new Request(`${PUBLIC_URL}/orgs/${org.id}/calls/${callId}/live`, { headers: { cookie: who.cookie } }), org.id, callId, 'view')).status;
  /** What the call page knows of who spoke. */
  const lines = async (callId: string) => (await live.state(org.id, callId, (await live.find(org.id, callId))!)).transcript.map(({ speaker, rep, text }) => ({ speaker, rep, text }));
  return { server, org, other, db, rep, mate, stranger, made, uploads, record, name, say, heard, view, lines };
}

describe("recording a call on a rep's computer", () => {
  it('gives a member a token for their own company only', async () => {
    const { rep, stranger, other, org, made, record } = await setup();
    const id = randomUUID();
    const r = await record(rep, { id, bookingId: 'bk1' });
    expect(r).toEqual({ status: 201, body: { id, callId: expect.any(String), uploadToken: 'token-1' } });
    expect(made[0]!.metadata).toEqual({ org: org.id, call: r.body.callId, recording: id, user: rep.userId, booking: 'bk1' });

    expect((await record(null, { id: randomUUID() })).status).toBe(401);
    expect((await record(stranger, { id: randomUUID() })).status).toBe(404);
    expect((await record(stranger, { id: randomUUID(), bookingId: 'bk1' }, other.id)).status).toBe(404);
    expect((await record(rep, { id: 'not-an-id' })).status).toBe(400);
    expect(made).toHaveLength(1);
  });

  it('has a note posted in the meeting chat only when the rep wants one', async () => {
    const { rep, made, record } = await setup();
    await record(rep, { id: randomUUID(), chatNote: true });
    await record(rep, { id: randomUUID(), chatNote: false });
    await record(rep, { id: randomUUID() });
    expect(made.map((m) => m.chatMessage)).toEqual([CHAT_NOTE, undefined, undefined]);
  });

  it('makes one recording however often record is pressed', async () => {
    const { rep, mate, org, server, uploads, record } = await setup();
    const id = randomUUID();
    const [a, b] = await Promise.all([record(rep, { id, bookingId: 'bk1' }), record(rep, { id, bookingId: 'bk1' })]);
    expect(b).toEqual(a);
    expect(await record(rep, { id, bookingId: 'bk1' })).toEqual(a);
    expect(uploads.createSdkUpload).toHaveBeenCalledTimes(1);
    const recordings = desktopRecordings({ control: server.control });
    expect(await recordings.ofBooking(org.id, 'bk1')).toHaveLength(1);
    // A teammate can't take it over, and one that has started gives no second token.
    expect((await record(mate, { id })).status).toBe(404);
    await recordings.mark(org.id, 'up-1', 'started', '2026-12-29T17:00:00Z');
    expect(await record(rep, { id })).toMatchObject({ status: 409, body: { error: 'over' } });
  });

  it('makes no token at the monthly cap, and says why', async () => {
    const { server, org, rep, made, record } = await setup();
    await usageMeter({ control: server.control, defaults: LIMITS }).add(org.id, 'bot_minutes', 60);
    expect(await record(rep, { id: randomUUID() })).toMatchObject({ status: 409, body: { error: 'cap', message: expect.stringContaining('60 notetaker minutes') } });
    expect(made).toHaveLength(0);
  });

  it('says so when Recall fails, keeps its answer out of the reply, and works on the next press', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { rep, org, server, uploads, record } = await setup();
    const id = randomUUID();
    uploads.createSdkUpload.mockRejectedValueOnce(new Error('Recall POST /sdk_upload/ failed (500)'));
    expect(await record(rep, { id, bookingId: 'bk1' })).toEqual({ status: 502, body: { error: 'recall', message: 'The recording could not start. Try again.' } });
    expect(warn).toHaveBeenCalledOnce();
    expect(await desktopRecordings({ control: server.control }).ofBooking(org.id, 'bk1')).toEqual([]);
    expect((await record(rep, { id, bookingId: 'bk1' })).status).toBe(201);
  });

  it('starts over one the server lost before Recall answered', async () => {
    const { rep, org, server, record } = await setup();
    const id = randomUUID();
    await desktopRecordings({ control: server.control }).add(org.id, { id, userId: rep.userId });
    expect((await record(rep, { id })).body.uploadToken).toBe('token-1');
  });

  it("hears a booked call in the same place as its bot, and a second recording carries on", async () => {
    const { rep, db, record, say, heard } = await setup();
    await db.execute("INSERT INTO calls (id, booking_id, status, hook_secret, created_at) VALUES ('call1', 'bk1', 'scheduled', 'bots-own', 'x')");
    const first = await record(rep, { id: randomUUID(), bookingId: 'bk1' });
    const second = await record(rep, { id: randomUUID(), bookingId: 'bk1' });
    expect([first.body.callId, second.body.callId]).toEqual(['call1', 'call1']);
    expect((await say(0, 'Hello')).status).toBe(200);
    expect((await say(1, 'Again')).status).toBe(200);
    expect((await say(0, 'Fake', 'wrong')).status).toBe(401);
    expect(await heard('call1')).toEqual(['Hello', 'Again']);
  });

  it.each([
    ['room', [{ speaker: 'In The Room', rep: false, text: 'Hello' }, { speaker: 'In The Room', rep: false, text: 'Hi' }]],
    ['app', [{ speaker: 'Rep', rep: true, text: 'Hello' }, { speaker: 'Dana Owner', rep: false, text: 'Hi' }]],
  ] as const)('records only sound with no meeting, and says who spoke as far as it can be known (%s)', async (source, expected) => {
    const { server, rep, org, made, record, say, lines } = await setup();
    const { status, body } = await record(rep, { id: randomUUID(), bookingId: 'bk1', source });
    expect(status).toBe(201);
    expect(made[0]!.soundOnly).toBe(true);
    expect((await desktopRecordings({ control: server.control }).ofBooking(org.id, 'bk1'))[0]!.source).toBe(source);
    await say(0, 'Hello', undefined, { id: 1, name: 'Host', is_host: true });
    await say(0, 'Hi', undefined, { id: 2, name: 'Guest', is_host: false });
    expect(await lines(body.callId!)).toEqual(expected);
  });

  it('takes only the kinds of sound it knows, and a meeting has none', async () => {
    const { rep, made, record } = await setup();
    expect((await record(rep, { id: randomUUID(), source: 'phone' })).status).toBe(400);
    await record(rep, { id: randomUUID() });
    expect(made.map((m) => [m.soundOnly, m.transcriptWebhookUrl.includes('source=')])).toEqual([[false, false]]);
  });

  it('gives a booking with no call yet one that no bot will also join', async () => {
    const { rep, db, record } = await setup();
    const { callId } = (await record(rep, { id: randomUUID(), bookingId: 'bk1' })).body;
    expect((await db.execute('SELECT id, status FROM calls')).rows.map((r) => [r.id, r.status])).toEqual([[callId, 'no_bot']]);
  });

  it('keeps a call with no booking to the rep who records it', async () => {
    const { rep, mate, record, say, heard, view } = await setup();
    const id = randomUUID();
    expect((await record(rep, { id })).body.callId).toBe(id);
    expect((await say(0, 'Hello')).status).toBe(200);
    expect(await heard(id)).toEqual(['Hello']);
    expect([await view(rep, id), await view(mate, id)]).toEqual([200, 404]);
  });

  it('answers 503 on a server with no Recall key', async () => {
    const { rep, record } = await setup(false);
    expect((await record(rep, { id: randomUUID() })).status).toBe(503);
  });

  it("takes the call's bot away first, and leaves the recording to a bot that can't be", async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const recordBy = vi.fn(async () => ({ callId: '', status: 'no_bot' as const, note: '' }));
    const { rep, org, made, record } = await setup(true, recordBy);
    expect((await record(rep, { id: randomUUID(), bookingId: 'bk1' })).status).toBe(201);
    expect(recordBy.mock.calls).toEqual([[org.id, 'bk1', 'computer', undefined]]);
    recordBy.mockRejectedValueOnce(new Error('It already joined'));
    expect(await record(rep, { id: randomUUID(), bookingId: 'bk1' })).toMatchObject({ status: 409, body: { error: 'bot', message: 'The meeting bot is still on this call, so it does the recording.' } });
    expect(made).toHaveLength(1);
    // A call with no booking has no bot.
    expect((await record(rep, { id: randomUUID() })).status).toBe(201);
    expect(recordBy).toHaveBeenCalledTimes(2);
  });
});

describe('naming a call recorded with no booking', () => {
  it('makes it a call at the time it was recorded, with its words and notes', async () => {
    const { rep, db, org, server, record, name, say, heard } = await setup();
    const id = randomUUID();
    await record(rep, { id });
    await say(0, 'Hello');
    await desktopRecordings({ control: server.control }).mark(org.id, 'up-1', 'started', '2026-12-29T17:00:00Z');
    await db.execute({ sql: "INSERT INTO call_notes (id, source, user_id, bot_id, status, created_at, updated_at) VALUES (?, 'calendar', ?, '', 'transcribing', 'x', 'x')", args: [id, rep.userId] });
    const named = await name(rep, id, { name: ' Nia Newcomer ', email: 'Nia@Roofing.test' });
    expect(named).toEqual({ status: 200, body: { bookingId: expect.any(String) } });
    const { bookingId } = named.body;
    const booking = (await db.execute({ sql: "SELECT prospect_email, starts_at, record_by, payload ->> '$.prospectName' AS name FROM bookings WHERE id = ?", args: [bookingId!] })).rows[0]!;
    expect({ ...booking }).toMatchObject({ prospect_email: 'nia@roofing.test', starts_at: '2026-12-29T17:00:00.000Z', record_by: 'computer', name: 'Nia Newcomer' });
    expect({ ...(await db.execute('SELECT id, source, booking_id FROM call_notes')).rows[0] }).toMatchObject({ id, source: 'booking', booking_id: bookingId });
    expect((await desktopRecordings({ control: server.control }).ofBooking(org.id, bookingId!)).map((r) => r.id)).toEqual([id]);
    await say(0, 'Still here');
    expect(await heard(id)).toEqual(['Hello', 'Still here']);
    // A second recording of the call carries on in the same place.
    expect((await record(rep, { id: randomUUID(), bookingId })).body.callId).toBe(id);
    // Sent twice, it is still one call.
    expect(await name(rep, id, { name: 'Someone Else' })).toEqual(named);
    expect((await db.execute('SELECT count(*) AS n FROM bookings')).rows[0]!.n).toBe(2);
  });

  it('needs a name, takes no email, and is only for the rep who recorded it', async () => {
    const { rep, mate, stranger, db, record, name } = await setup();
    const id = randomUUID();
    await record(rep, { id });
    expect((await name(rep, id, { name: ' ' })).status).toBe(400);
    expect((await name(rep, id, { name: 'Nia', email: 'nope' })).status).toBe(400);
    expect((await name(mate, id, { name: 'Nia' })).status).toBe(404);
    expect((await name(stranger, id, { name: 'Nia' })).status).toBe(404);
    expect((await name(rep, randomUUID(), { name: 'Nia' })).status).toBe(404);
    const { body } = await name(rep, id, { name: 'Nia' });
    expect((await db.execute({ sql: 'SELECT prospect_email FROM bookings WHERE id = ?', args: [body.bookingId!] })).rows[0]!.prospect_email).toBeNull();
  });

  it('leaves a recording already on a booking where it is', async () => {
    const { rep, record, name } = await setup();
    const id = randomUUID();
    await record(rep, { id, bookingId: 'bk1' });
    expect((await name(rep, id, { name: 'Nia' })).body.bookingId).toBe('bk1');
  });
});
