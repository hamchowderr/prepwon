/** A rep's desktop app asks to record a call: who gets a token, one recording per press, and live speech from it. */
import { randomUUID } from 'node:crypto';

import type { ControlDb } from '@prepwon/db';
import type { CreateSdkUploadInput } from '@prepwon/meetings';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { desktopRecordings } from '../src/desktop/recordings.ts';
import { type LiveCalls, liveCalls } from '../src/live/service.ts';
import { usageMeter } from '../src/usage/caps.ts';
import { PUBLIC_URL, signIn, testServer, tick } from './helpers.ts';

afterEach(() => void vi.restoreAllMocks());

const LIMITS = { bot_minutes: 60, research_runs: null, model_tokens: null, practice_minutes: null };

async function setup(recall = true) {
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
  /** Sends one line to the address given to Recall for the nth upload. */
  const say = (n: number, text: string, token?: string) => {
    const url = new URL(made[n]!.transcriptWebhookUrl);
    if (token) url.searchParams.set('token', token);
    const callId = url.pathname.split('/').at(-2)!;
    const line = { event: 'transcript.data', data: { data: { participant: { id: 2, name: 'Dana Owner', is_host: false }, words: [{ text, start_timestamp: { relative: 1 } }] } } };
    return server.handlers.transcript(new Request(url, { method: 'POST', body: JSON.stringify(line) }), org.id, callId);
  };
  const heard = async (callId: string) => (await live.state(org.id, callId, (await live.find(org.id, callId))!)).transcript.map((u) => u.text);
  const view = async (who: { cookie: string }, callId: string) =>
    (await server.handlers.call(new Request(`${PUBLIC_URL}/orgs/${org.id}/calls/${callId}/live`, { headers: { cookie: who.cookie } }), org.id, callId, 'view')).status;
  return { server, org, other, db, rep, mate, stranger, made, uploads, record, say, heard, view };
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
});
