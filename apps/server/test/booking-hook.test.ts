import { describe, expect, it } from 'vitest';

import { KEEP_DELIVERIES } from '@prepwon/db';
import { PUBLIC_URL, testServer, tick } from './helpers.ts';

/** A booking tool's delivery in its own shape: nested guest, split name, website among form answers, zoned time. */
const toolDelivery = (id: string) => ({
  event: 'booking.confirmed',
  booking: {
    id,
    start_time: '2026-12-18T17:00:00+00:00',
    location_details: { online_platform_link: 'https://meet.google.com/abc-defg-hij' },
    custom_form_data: { business_site: 'ridgeroofing.example' },
  },
  guest: { first_name: 'Dana', last_name: 'Ortiz', email: 'dana@gmail.com' },
});

async function signIn(server: Awaited<ReturnType<typeof testServer>>, email: string) {
  const req = (path: string, body: unknown) =>
    new Request(`${PUBLIC_URL}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: PUBLIC_URL }, body: JSON.stringify(body) });
  await server.handlers.auth(req('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' }));
  await tick();
  const code = server.sent.filter((s) => s.email === email).at(-1)!.code;
  const res = await server.handlers.auth(req('/api/auth/sign-in/email-otp', { email, otp: code }));
  const cookie = res.headers.get('set-cookie')!.split(';')[0]!;
  const session = (await (await server.handlers.auth(new Request(`${PUBLIC_URL}/api/auth/get-session`, { headers: { cookie } }))).json()) as { user: { id: string } };
  return { cookie, userId: session.user.id };
}

async function setup() {
  const server = await testServer();
  const org = await server.control.createOrg({ name: 'Example Automation Co' });
  const secret = await server.control.setBookingsSecret(org.id);
  const owner = await signIn(server, 'owner@example-automation.test');
  const member = await signIn(server, 'rep@example-automation.test');
  await server.control.addMember(org.id, owner.userId, 'owner');
  await server.control.addMember(org.id, member.userId, 'member');
  const deliver = (body: unknown, key = secret) =>
    server.handlers.bookings(
      new Request(`${PUBLIC_URL}/orgs/${org.id}/bookings?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      org.id,
    );
  const hook = async (who: { cookie: string }, method = 'GET', body?: unknown) => {
    const res = await server.handlers.bookingHook(
      new Request(`${PUBLIC_URL}/orgs/${org.id}/booking-hook`, {
        method,
        headers: { 'content-type': 'application/json', cookie: who.cookie },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      org.id,
    );
    return { status: res.status, body: (await res.json()) as HookView };
  };
  const db = await server.control.openOrgDb(org.id);
  return { server, org, owner, member, deliver, hook, db };
}

type HookView = {
  tool: string | null;
  mapping: Record<string, string> | null;
  deliveries: { status: string; bookingId: string | null; missing: string[]; fields: { path: string; value: string }[]; guess: Record<string, string> }[];
};

describe('booking webhook', () => {
  it('keeps a delivery it cannot read, and books it once the owner maps the fields', async () => {
    const t = await setup();
    const first = await t.deliver(toolDelivery('fb-1'));
    expect(first.status).toBe(422);
    expect(((await first.json()) as { missing: string[] }).missing).toEqual(['website']);

    const view = (await t.hook(t.member)).body;
    expect(view.deliveries[0]!.status).toBe('incomplete');
    expect(view.deliveries[0]!.fields).toContainEqual({ path: 'booking.custom_form_data.business_site', value: 'ridgeroofing.example' });
    expect(view.deliveries[0]!.guess).toMatchObject({ prospectEmail: 'guest.email', firstName: 'guest.first_name', lastName: 'guest.last_name', meetingUrl: 'booking.location_details.online_platform_link' });

    const mapping = {
      ...view.deliveries[0]!.guess,
      website: 'booking.custom_form_data.business_site',
      startAt: 'booking.start_time',
      bookingId: 'booking.id',
    };
    const saved = await t.hook(t.owner, 'PUT', { tool: 'fluentbooking', mapping });
    expect(saved.status).toBe(200);
    expect(saved.body.tool).toBe('fluentbooking');
    expect(saved.body.deliveries[0]!.status).toBe('booked');

    const { rows } = await t.db.execute('SELECT payload, prospect_website, starts_at FROM bookings');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.prospect_website).toBe('https://ridgeroofing.example');
    expect(rows[0]!.starts_at).toBe('2026-12-18T17:00:00.000Z');
    expect(JSON.parse(String(rows[0]!.payload))).toMatchObject({ prospectName: 'Dana Ortiz', prospectEmail: 'dana@gmail.com' });

    // The next delivery is read with the saved mapping; a repeat makes no second booking.
    expect((await t.deliver(toolDelivery('fb-2'))).status).toBe(201);
    expect((await t.deliver(toolDelivery('fb-2'))).status).toBe(200);
    expect((await t.db.execute('SELECT id FROM bookings')).rows).toHaveLength(2);
    expect((await t.hook(t.member)).body.deliveries.map((d) => d.status)).toEqual(['repeated', 'booked', 'booked']);
  });

  it('refuses a wrong secret and keeps nothing from it', async () => {
    const t = await setup();
    expect((await t.deliver(toolDelivery('x'), 'wrong')).status).toBe(401);
    expect((await t.hook(t.member)).body.deliveries).toEqual([]);
  });

  it('lets members see the webhook but only owners change it', async () => {
    const t = await setup();
    const res = await t.hook(t.member, 'PUT', { tool: 'calendly', mapping: {} });
    expect(res.status).toBe(403);
    expect((await t.hook(t.owner)).body.tool).toBeNull();
    expect((await t.hook(t.owner, 'PUT', { tool: 'calendly', mapping: { nope: 'x' } })).status).toBe(400);
  });

  it(`keeps only the last ${KEEP_DELIVERIES} deliveries`, async () => {
    const t = await setup();
    for (let i = 0; i < KEEP_DELIVERIES + 3; i++) await t.deliver({ hello: i });
    expect((await t.db.execute('SELECT COUNT(*) AS n FROM booking_deliveries')).rows[0]!.n).toBe(KEEP_DELIVERIES);
  });
});
