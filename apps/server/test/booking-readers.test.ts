import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { verifySignature } from '../src/bookings/intake.ts';
import { PUBLIC_URL, signIn, testServer, tick } from './helpers.ts';

const fixture = (tool: string): Record<string, any> =>
  JSON.parse(readFileSync(join(import.meta.dirname, '../../../packages/domain/test/fixtures/booking', `${tool}.json`), 'utf8'));
const hmac = (secret: string, data: string) => createHmac('sha256', secret).update(data).digest('hex');

async function setup(tool: string, signingSecret?: string) {
  const started: string[] = [];
  const changes: [string, string][] = [];
  const server = await testServer({
    onBooking: async (_org, id) => void started.push(id),
    onBookingChange: async (_org, id, change) => void changes.push([id, change]),
  });
  const org = await server.control.createOrg({ name: 'Example Automation Co' });
  const key = await server.control.setBookingsSecret(org.id);
  const owner = await signIn(server, 'owner@example-automation.test');
  await server.control.addMember(org.id, owner.userId, 'owner');
  const put = await server.handlers.bookingHook(
    new Request(`${PUBLIC_URL}/orgs/${org.id}/booking-hook`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({ tool, mapping: {}, ...(signingSecret && { signingSecret }) }),
    }),
    org.id,
  );
  expect(put.status).toBe(200);
  const deliver = async (body: unknown, headers: Record<string, string> = {}) => {
    const res = await server.handlers.bookings(
      new Request(`${PUBLIC_URL}/orgs/${org.id}/bookings?key=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
      org.id,
    );
    await tick();
    return { status: res.status, body: (await res.json()) as { id?: string; status?: string; error?: string } };
  };
  const db = await server.control.openOrgDb(org.id);
  return { server, org, owner, deliver, db, started, changes };
}

describe('ready-made booking readers on the webhook', () => {
  it('books a Cal.com booking with no mapping, moves it, then cancels it', async () => {
    const t = await setup('calcom');
    const created = fixture('calcom');
    const first = await t.deliver(created);
    expect(first).toMatchObject({ status: 201, body: { status: 'booked' } });
    expect(t.started).toEqual([first.body.id]);

    const moved = await t.deliver({
      ...created,
      triggerEvent: 'BOOKING_RESCHEDULED',
      payload: { ...created.payload, uid: 'new-uid', rescheduleUid: 'unique-booking-id', startTime: '2026-12-19T18:00:00Z' },
    });
    expect(moved).toEqual({ status: 200, body: { id: first.body.id, status: 'moved' } });
    // A repeat of the move changes nothing.
    expect((await t.deliver({ ...created, triggerEvent: 'BOOKING_RESCHEDULED', payload: { ...created.payload, uid: 'new-uid', rescheduleUid: 'unique-booking-id', startTime: '2026-12-19T18:00:00Z' } })).body.status).toBe('repeated');

    const cancelled = await t.deliver({ ...created, triggerEvent: 'BOOKING_CANCELLED', payload: { ...created.payload, uid: 'new-uid', startTime: '2026-12-19T18:00:00Z' } });
    expect(cancelled).toEqual({ status: 200, body: { id: first.body.id, status: 'cancelled' } });

    const { rows } = await t.db.execute('SELECT starts_at, cancelled_at, booking_key FROM bookings');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ starts_at: '2026-12-19T18:00:00.000Z', booking_key: 'id:calcom:new-uid' });
    expect(rows[0]!.cancelled_at).not.toBeNull();
    expect(t.started).toHaveLength(1);
    expect(t.changes).toEqual([
      [first.body.id, 'moved'],
      [first.body.id, 'cancelled'],
    ]);
  });

  it('records events it does not act on, and a cancel for a booking it never saw', async () => {
    const t = await setup('tidycal');
    expect((await t.deliver({ ...fixture('tidycal'), type: 'booking.approved_pending' })).body.status).toBe('ignored');
    expect((await t.deliver({ ...fixture('tidycal'), type: 'booking.cancelled' })).body.status).toBe('ignored');
    expect((await t.db.execute('SELECT id FROM bookings')).rows).toHaveLength(0);
  });

  it('checks a timestamped signature once the signing secret is saved, and refuses a bad one', async () => {
    const secret = 'whsec_test_secret_value';
    const t = await setup('tidycal', secret);
    const raw = JSON.stringify(fixture('tidycal'));
    const now = Math.floor(Date.now() / 1000);
    expect((await t.deliver(raw, { 'tidycal-signature': `t=${now},v1=${hmac('wrong-secret', `${now}.${raw}`)}` })).status).toBe(401);
    expect((await t.deliver(raw)).status).toBe(401);
    // An old signature is a replay.
    const old = now - 3600;
    expect((await t.deliver(raw, { 'tidycal-signature': `t=${old},v1=${hmac(secret, `${old}.${raw}`)}` })).status).toBe(401);
    expect((await t.deliver(raw, { 'tidycal-signature': `t=${now},v1=${hmac(secret, `${now}.${raw}`)}` })).status).toBe(201);
    // Refused deliveries are not kept.
    const deliveries = (await t.db.execute('SELECT status FROM booking_deliveries')).rows.map((r) => r.status);
    expect(deliveries).toEqual(['booked']);
  });

  it('keeps the signing secret out of what the screen reads', async () => {
    const t = await setup('savvycal', 'savvy-secret-123');
    const res = await t.server.handlers.bookingHook(new Request(`${PUBLIC_URL}/orgs/${t.org.id}/booking-hook`, { headers: { cookie: t.owner.cookie } }), t.org.id);
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ tool: 'savvycal', signed: true });
    expect(text).not.toContain('savvy-secret-123');
  });
});

describe('signature schemes', () => {
  const raw = '{"a":1}';
  it('checks a plain hex HMAC (Cal.com) and a prefixed one (SavvyCal), in any letter case', () => {
    expect(verifySignature({ header: 'x', kind: 'hex' }, 's3cret', hmac('s3cret', raw), raw)).toBe(true);
    expect(verifySignature({ header: 'x', kind: 'hex' }, 's3cret', hmac('other', raw), raw)).toBe(false);
    expect(verifySignature({ header: 'x', kind: 'prefixed-hex', prefix: 'sha256=' }, 's3cret', `sha256=${hmac('s3cret', raw).toUpperCase()}`, raw)).toBe(true);
    expect(verifySignature({ header: 'x', kind: 'prefixed-hex', prefix: 'sha256=' }, 's3cret', hmac('s3cret', raw), raw)).toBe(false);
    expect(verifySignature({ header: 'x', kind: 'hex' }, 's3cret', null, raw)).toBe(false);
  });

  it('accepts any v1 in a timestamped header (key rotation), within its age', () => {
    const at = new Date('2026-12-17T12:00:00Z');
    const t = at.getTime() / 1000;
    const scheme = { header: 'x', kind: 'timestamped', maxAgeSeconds: 180 } as const;
    expect(verifySignature(scheme, 'k', `t=${t},v1=deadbeef,v1=${hmac('k', `${t}.${raw}`)}`, raw, at)).toBe(true);
    expect(verifySignature(scheme, 'k', `t=${t - 181},v1=${hmac('k', `${t - 181}.${raw}`)}`, raw, at)).toBe(false);
    expect(verifySignature(scheme, 'k', `v1=${hmac('k', `${t}.${raw}`)}`, raw, at)).toBe(false);
  });
});
