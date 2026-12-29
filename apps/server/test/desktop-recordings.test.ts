/**
 * Calls recorded on a rep's own computer: saved with or without a booking, several
 * to a call, minutes counted once, and never shared between companies.
 */
import { describe, expect, it } from 'vitest';

import { desktopRecordings } from '../src/desktop/recordings.ts';
import { usageMeter } from '../src/usage/caps.ts';
import { testServer } from './helpers.ts';

const NO_CAPS = { bot_minutes: null, research_runs: null, model_tokens: null, practice_minutes: null };

async function setup() {
  const { control } = await testServer();
  const org = await control.createOrg({ name: 'Acme Automation', website: 'https://acme.test' });
  const other = await control.createOrg({ name: 'Other Co', website: 'https://other.test' });
  for (const o of [org, other]) {
    const db = await control.openOrgDb(o.id);
    for (const id of ['b1', 'b2']) await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload) VALUES (?, '2026-12-29', '{}')", args: [id] });
  }
  const usage = usageMeter({ control, defaults: NO_CAPS });
  const minutes = async (orgId = org.id) => (await usage.used(orgId)).bot_minutes;
  return { org, other, minutes, recordings: desktopRecordings({ control, usage }) };
}

describe('calls recorded on a computer', () => {
  it('saves one with no booking, and names its call later', async () => {
    const { org, recordings } = await setup();
    const id = await recordings.add(org.id, { userId: 'rep' });
    expect(await recordings.ofBooking(org.id, 'b1')).toEqual([]);
    expect(await recordings.setBooking(org.id, id, 'b1')).toBe(true);
    expect(await recordings.ofBooking(org.id, 'b1')).toEqual([
      { id, bookingId: 'b1', userId: 'rep', uploadId: null, status: 'waiting', startedAt: null, endedAt: null, minutes: null, recordingId: null, source: null },
    ]);
  });

  it('remembers what the rep recorded without a meeting', async () => {
    const { org, recordings } = await setup();
    for (const source of ['room', 'app'] as const) await recordings.add(org.id, { userId: 'rep', bookingId: 'b1', source });
    expect((await recordings.ofBooking(org.id, 'b1')).map((r) => r.source).sort()).toEqual(['app', 'room']);
  });

  it('refuses a booking the company does not have', async () => {
    const { org, recordings } = await setup();
    await expect(recordings.add(org.id, { userId: 'rep', bookingId: 'nobody' })).rejects.toThrow(/FOREIGN KEY/);
  });

  it('keeps two recordings on one call, and adds up their minutes', async () => {
    const { org, recordings, minutes } = await setup();
    const first = await recordings.add(org.id, { userId: 'rep', bookingId: 'b1' });
    const second = await recordings.add(org.id, { userId: 'rep', bookingId: 'b1' });
    await recordings.setUpload(org.id, first, 'up-1');
    await recordings.setUpload(org.id, second, 'up-2');
    await recordings.mark(org.id, 'up-1', 'started', '2026-12-29T17:00:00Z');
    expect((await recordings.ofBooking(org.id, 'b1')).map((r) => r.status)).toEqual(['recording', 'waiting']);
    await recordings.mark(org.id, 'up-1', 'ended', '2026-12-29T17:10:00Z');
    await recordings.mark(org.id, 'up-2', 'started', '2026-12-29T17:12:00Z');
    await recordings.mark(org.id, 'up-2', 'ended', '2026-12-29T17:32:00Z');
    const saved = await recordings.ofBooking(org.id, 'b1');
    expect(saved.map((r) => [r.id, r.status])).toEqual([[first, 'saving'], [second, 'saving']]);
    expect(saved.map((r) => Math.round(r.minutes!))).toEqual([10, 20]);
    expect(await minutes()).toBeCloseTo(30, 3);
  });

  it('counts minutes once when events repeat or arrive out of order', async () => {
    const { org, recordings, minutes } = await setup();
    const id = await recordings.add(org.id, { userId: 'rep', bookingId: 'b1' });
    await recordings.setUpload(org.id, id, 'up-1');
    await recordings.mark(org.id, 'up-1', 'ended', '2026-12-29T17:10:00Z');
    expect(await minutes()).toBe(0);
    for (const at of ['2026-12-29T17:00:00Z', '2026-12-29T17:05:00Z']) await recordings.mark(org.id, 'up-1', 'started', at);
    await recordings.mark(org.id, 'up-1', 'ended', '2026-12-29T18:00:00Z');
    expect(await minutes()).toBeCloseTo(10, 3);
    expect((await recordings.ofBooking(org.id, 'b1'))[0]).toMatchObject({ status: 'saving', startedAt: '2026-12-29T17:00:00Z', endedAt: '2026-12-29T17:10:00Z' });
  });

  it('keeps the first upload a recording was given', async () => {
    const { org, recordings } = await setup();
    const id = await recordings.add(org.id, { userId: 'rep', bookingId: 'b1' });
    expect(await recordings.setUpload(org.id, id, 'up-1')).toBe(true);
    expect(await recordings.setUpload(org.id, id, 'up-2')).toBe(false);
    expect((await recordings.ofBooking(org.id, 'b1'))[0]!.uploadId).toBe('up-1');
  });

  it("never reads or changes another company's recordings", async () => {
    const { org, other, recordings, minutes } = await setup();
    const id = await recordings.add(org.id, { userId: 'rep', bookingId: 'b1' });
    await recordings.setUpload(org.id, id, 'up-1');
    expect(await recordings.ofBooking(other.id, 'b1')).toEqual([]);
    expect(await recordings.setBooking(other.id, id, 'b2')).toBe(false);
    await recordings.mark(other.id, 'up-1', 'started', '2026-12-29T17:00:00Z');
    await recordings.mark(other.id, 'up-1', 'ended', '2026-12-29T17:10:00Z');
    expect(await minutes(other.id)).toBe(0);
    expect((await recordings.ofBooking(org.id, 'b1'))[0]).toMatchObject({ bookingId: 'b1', status: 'waiting', minutes: null });
  });
});
