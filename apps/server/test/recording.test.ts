/** A real call's recording, with Recall stood in for. */
import { RecallError } from '@prepwon/meetings';
import { describe, expect, it, vi } from 'vitest';

import { PUBLIC_URL, signIn, testServer } from './helpers.ts';

async function setup({ recordingId = 'rec-1' as string | null } = {}) {
  const recordings = {
    getRecording: vi.fn(async (id: string): Promise<{ id: string; media_shortcuts?: Record<string, unknown> }> => ({ id, media_shortcuts: { audio_mixed: null, video_mixed: { data: { download_url: 'https://media.test/call.mp4' } } } })),
    deleteRecording: vi.fn(async (): Promise<unknown> => null),
  };
  const server = await testServer({ recordings: recordings as never });
  const org = await server.control.createOrg({ name: 'Acme Automation' });
  const owner = await signIn(server, 'owner@acme.test');
  const rep = await signIn(server, 'rep@acme.test');
  const stranger = await signIn(server, 'someone@other.test');
  await server.control.addMember(org.id, owner.userId, 'owner');
  await server.control.addMember(org.id, rep.userId, 'member');
  const db = await server.control.openOrgDb(org.id);
  await db.execute({
    sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, recording_id, status, created_at, updated_at) VALUES ('c1', 'booking', 'b1', 'bot', ?, 'ready', '', '')",
    args: [recordingId],
  });
  const ask = (cookie: string, method = 'GET', booking = 'b1') =>
    server.handlers.callRecording(new Request(`${PUBLIC_URL}/orgs/${org.id}/bookings/${booking}/recording`, { method, headers: { cookie } }), org.id, booking);
  return { recordings, owner, rep, stranger, ask, db };
}

describe("a real call's recording", () => {
  it('plays from a fresh address each time, for anyone in the company', async () => {
    const t = await setup();
    const ready = { state: 'ready', url: 'https://media.test/call.mp4', offset: 0 };
    expect(await (await t.ask(t.rep.cookie)).json()).toEqual(ready);
    expect(await (await t.ask(t.owner.cookie)).json()).toEqual(ready);
    expect(t.recordings.getRecording).toHaveBeenCalledTimes(2);
    expect((await t.ask('')).status).toBe(401);
    expect((await t.ask(t.stranger.cookie)).status).toBe(404);
    expect((await t.ask(t.rep.cookie, 'GET', 'other')).status).toBe(404);
  });

  it('prefers the sound alone when Recall made it', async () => {
    const t = await setup();
    t.recordings.getRecording.mockResolvedValue({ id: 'rec-1', media_shortcuts: { audio_mixed: { data: { download_url: 'https://media.test/call.mp3' } }, video_mixed: { data: { download_url: 'https://media.test/call.mp4' } } } });
    expect(await (await t.ask(t.rep.cookie)).json()).toMatchObject({ url: 'https://media.test/call.mp3' });
  });

  it('is deleted by an owner only, and never asked for again', async () => {
    const t = await setup();
    expect((await t.ask(t.rep.cookie, 'DELETE')).status).toBe(403);
    expect(t.recordings.deleteRecording).not.toHaveBeenCalled();
    t.recordings.deleteRecording.mockRejectedValueOnce(new RecallError('busy', 500, null));
    expect((await t.ask(t.owner.cookie, 'DELETE')).status).toBe(502);
    expect(await (await t.ask(t.rep.cookie)).json()).toMatchObject({ state: 'ready' });
    expect((await t.ask(t.owner.cookie, 'DELETE')).status).toBe(204);
    expect(t.recordings.deleteRecording).toHaveBeenLastCalledWith('rec-1');
    t.recordings.getRecording.mockClear();
    expect(await (await t.ask(t.rep.cookie)).json()).toEqual({ state: 'deleted' });
    expect(t.recordings.getRecording).not.toHaveBeenCalled();
  });

  it('says so when Recall no longer has it, and has none for a call that was not recorded', async () => {
    const t = await setup();
    t.recordings.getRecording.mockRejectedValueOnce(new RecallError('gone', 404, null));
    expect(await (await t.ask(t.rep.cookie)).json()).toEqual({ state: 'failed' });
    t.recordings.getRecording.mockResolvedValueOnce({ id: 'rec-1', media_shortcuts: {} });
    expect(await (await t.ask(t.rep.cookie)).json()).toEqual({ state: 'failed' });
    t.recordings.getRecording.mockRejectedValueOnce(new RecallError('down', 500, null));
    expect((await t.ask(t.rep.cookie)).status).toBe(502);
    const none = await setup({ recordingId: null });
    expect((await none.ask(none.rep.cookie)).status).toBe(404);
  });

  it('plays every recording of a call recorded twice on a computer, and deletes them all', async () => {
    const t = await setup();
    await t.db.execute("INSERT INTO bookings (id, created_at, payload) VALUES ('b1', '', '{}')");
    for (const [n, at] of [[1, '2026-12-17T16:00:00Z'], [2, '2026-12-17T16:12:00Z'], [3, '2026-12-01T16:00:00Z']])
      await t.db.execute({ sql: "INSERT INTO desktop_recordings (id, booking_id, user_id, recording_id, status, created_at, started_at) VALUES (?, 'b1', 'rep', ?, 'noted', ?, ?)", args: [`d${n}`, `rec-${n}`, at!, at!] });
    t.recordings.getRecording.mockImplementation(async (id) => ({ id, media_shortcuts: { audio_mixed: { data: { download_url: `https://media.test/${id}.mp3` } } } }));
    // The third is of an earlier meeting under the same booking.
    const parts = [{ url: 'https://media.test/rec-1.mp3', from: 0 }, { url: 'https://media.test/rec-2.mp3', from: 720 }];
    expect(await (await t.ask(t.rep.cookie)).json()).toEqual({ state: 'ready', url: parts[0]!.url, offset: 0, parts });
    expect((await t.ask(t.owner.cookie, 'DELETE')).status).toBe(204);
    expect(t.recordings.deleteRecording.mock.calls).toEqual([['rec-1'], ['rec-2']]);
  });
});
