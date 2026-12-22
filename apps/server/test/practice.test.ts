/**
 * Practice calls with no network: a rep starts one from a booking, ThunderPhone's
 * signed requests (web.incoming, web.complete) are made here with its own SDK.
 */
import { orgLibrary } from '@prepwon/db';
import type { PracticeOwner, Report } from '@prepwon/domain';
import { computeSignature, SIGNATURE_HEADER } from '@thunderphone/sdk';
import { describe, expect, it } from 'vitest';

import { insertBooking } from '../src/bookings/intake.ts';
import { practiceFromEnv, THUNDERPHONE_WEBHOOK_PATH } from '../src/practice/handlers.ts';
import { usageMeter } from '../src/usage/caps.ts';
import { PUBLIC_URL, signIn, testServer } from './helpers.ts';

const SECRET = 'whsec_key';
const ENDPOINT_SECRET = 'whsec_endpoint';
const PRACTICE = { publishableKey: 'pk_live_test', webhookSecrets: [SECRET, ENDPOINT_SECRET] };
const PROBLEM = 'Quotes sit for a week before anyone follows up';

const report: Report = {
  version: 1,
  prospect: { name: 'Ada Lee', email: 'ada@example.com', website: 'https://example.com' },
  company: { name: 'Example Roofing', domain: 'example.com', description: null },
  industry: 'Roofing',
  facts: [],
  notFound: [],
  problems: [{ lever: 'conv', problem: PROBLEM, quote: '', source: '', ask: '', basis: 'business' }],
  focus: null,
  fixes: [],
  numbersToAsk: [],
  notes: [],
};

async function setup({ practice = PRACTICE as typeof PRACTICE | null, cap = null as number | null, ready = true } = {}) {
  const server = await testServer({
    practice,
    usage: (control) => usageMeter({ control, defaults: { bot_minutes: null, research_runs: null, model_tokens: null, practice_minutes: cap } }),
  });
  const org = await server.control.createOrg({ name: 'Acme Automation' });
  const rep = await signIn(server, 'rep@acme.test');
  await server.control.addMember(org.id, rep.userId, 'member');
  const db = await server.control.openOrgDb(org.id);
  await orgLibrary(db).addPlaybook({ templateId: 'roofing' });
  const bookingId = (await insertBooking(
    db,
    {
      prospectEmail: 'ada@example.com',
      prospectName: 'Ada Lee',
      website: 'https://example.com',
      meetingUrl: 'https://meet.google.com/abc-defg-hij',
      startAt: '2030-01-01T15:00:00Z',
    },
    'tool:practice',
  ))!;
  if (ready) {
    await db.execute({
      sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r1', ?, 'ready', ?, '', '')",
      args: [bookingId, JSON.stringify(report)],
    });
  }

  const start = (cookie = rep.cookie, orgId = org.id, booking = bookingId, method = 'POST') =>
    server.handlers.practice(new Request(`${PUBLIC_URL}/orgs/${orgId}/bookings/${booking}/practice`, { method, headers: { cookie } }), orgId, booking);
  const look = (cookie = rep.cookie) => start(cookie, org.id, bookingId, 'GET');
  const send = (event: unknown, { secret = SECRET, ageSeconds = 0 } = {}) => {
    const body = JSON.stringify(event);
    const timestamp = Math.floor(Date.now() / 1000) - ageSeconds;
    const signature = computeSignature(secret, { timestamp, method: 'POST', path: THUNDERPHONE_WEBHOOK_PATH, body });
    return server.handlers.practiceWebhook(
      new Request(`${PUBLIC_URL}${THUNDERPHONE_WEBHOOK_PATH}`, { method: 'POST', headers: { [SIGNATURE_HEADER]: `t=${timestamp},v1=${signature}` }, body }),
    );
  };
  const ask = (code: string, callId = 42, options = {}) =>
    send({ type: 'web.incoming', data: { call_id: callId, origin_domain: 'https://app.test', publishable_key_prefix: 'pk_live_test', website_context: code } }, options);
  const calls = async () => (await db.execute('SELECT * FROM practice_calls')).rows;
  const minutes = async () => Number((await server.control.client.execute('SELECT practice_minutes FROM org_usage')).rows[0]?.practice_minutes ?? 0);
  return { server, org, rep, db, bookingId, start, look, send, ask, calls, minutes };
}

const begin = async (t: Awaited<ReturnType<typeof setup>>) => (await (await t.start()).json()) as { id: string; code: string };
const ended = (callId = 42) => ({
  type: 'web.complete',
  event_id: 'evt-1',
  data: {
    call_id: callId,
    duration_seconds: 90,
    end_reason: 'user_hangup',
    transcripts: [
      { role: 'model', content_type: 'text/plain', content: 'Hello, Ada Lee speaking.', start_ms: 0 },
      { role: 'user', content_type: 'text/plain', content: 'Hi Ada, how do quotes go out today?', start_ms: 2500 },
      { role: 'system', content_type: 'application/json', content: { event: 'x' } },
      { role: 'model', content_type: 'text/plain', content: '  ' },
    ],
  },
});

describe('starting a practice call', () => {
  it('gives a member a code that expires in two minutes, and nothing about the owner', async () => {
    const t = await setup();
    const res = await t.start();
    expect(res.status).toBe(201);
    const text = await res.text();
    const body = JSON.parse(text) as Record<string, string>;
    expect(Object.keys(body).sort()).toEqual(['code', 'expiresAt', 'id', 'publishableKey']);
    expect(Date.parse(body.expiresAt!) - Date.now()).toBeLessThanOrEqual(120_000);
    expect(text).not.toContain('Quotes sit');
    // Only the code's hash is kept.
    expect(JSON.stringify((await t.server.control.client.execute('SELECT * FROM practice_links')).rows)).not.toContain(body.code);
    expect(await t.calls()).toMatchObject([{ id: body.id, booking_id: t.bookingId, user_id: t.rep.userId, status: 'waiting' }]);
  });

  it('refuses people signed out, outside the company, or with no such booking', async () => {
    const t = await setup();
    const stranger = await signIn(t.server, 'someone@other.test');
    expect((await t.start('')).status).toBe(401);
    expect((await t.start(stranger.cookie)).status).toBe(404);
    expect((await t.start(t.rep.cookie, t.org.id, 'missing')).status).toBe(404);
    expect(await t.calls()).toEqual([]);
  });

  it('says whether a call can start, without starting one', async () => {
    const t = await setup();
    expect(await (await t.look()).json()).toEqual({ ready: true });
    expect((await t.look('')).status).toBe(401);
    expect(await t.calls()).toEqual([]);
  });

  it('waits for the report', async () => {
    const t = await setup({ ready: false });
    expect(await (await t.look()).json()).toEqual({ ready: false });
    expect((await t.start()).status).toBe(409);
  });

  it('starts nothing at the monthly cap, and says why', async () => {
    const t = await setup({ cap: 1 });
    const { code } = await begin(t);
    await t.ask(code);
    await t.send(ended(), { secret: ENDPOINT_SECRET });
    const res = await t.start();
    expect(res.status).toBe(429);
    expect(((await res.json()) as { message: string }).message).toMatch(/^Your company used its 1 practice minutes for this month/);
    expect(await t.calls()).toHaveLength(1);
  });

  it('is off without a ThunderPhone key', async () => {
    const t = await setup({ practice: null });
    expect((await t.start()).status).toBe(503);
    expect((await t.look()).status).toBe(503);
    expect((await t.ask('x')).status).toBe(503);
    expect(practiceFromEnv({})).toBeNull();
    expect(practiceFromEnv({ THUNDERPHONE_PUBLISHABLE_KEY: 'pk_live_x', THUNDERPHONE_WEBHOOK_SECRETS: ' ' })).toBeNull();
    expect(practiceFromEnv({ THUNDERPHONE_PUBLISHABLE_KEY: 'pk_live_x', THUNDERPHONE_WEBHOOK_SECRETS: 'a, b' })).toEqual({ publishableKey: 'pk_live_x', webhookSecrets: ['a', 'b'] });
  });
});

describe("ThunderPhone's requests", () => {
  it('answers a good code with the owner to play', async () => {
    const t = await setup();
    const { code } = await begin(t);
    const res = await t.ask(code);
    expect(res.status).toBe(200);
    const config = (await res.json()) as { prompt: string; voice: string; opening_line: string };
    expect(config).toMatchObject({ voice: 'john', product: 'bolt', opening_line: 'Hello, Ada Lee speaking.' });
    expect(config.prompt).toContain(PROBLEM);
    const [call] = await t.calls();
    expect(call!.status).toBe('live');
    expect((JSON.parse(String(call!.owner)) as PracticeOwner).numbers).not.toBeNull();
  });

  it('gives no owner for a bad or old signature, or a used, unknown or missing code', async () => {
    const t = await setup();
    const { code } = await begin(t);
    expect((await t.ask(code, 42, { secret: 'whsec_wrong' })).status).toBe(401);
    expect((await t.ask(code, 42, { ageSeconds: 400 })).status).toBe(401);
    expect((await t.ask('made-up')).status).toBe(403);
    expect((await t.send({ type: 'web.incoming', data: { call_id: 42 } })).status).toBe(403);
    expect((await t.calls())[0]!.status).toBe('waiting');
    expect((await t.ask(code)).status).toBe(200);
    expect((await t.ask(code, 43)).status).toBe(403);
  });

  it('gives no owner for an expired code', async () => {
    const t = await setup();
    const { code } = await begin(t);
    await t.server.control.client.execute("UPDATE practice_links SET expires_at = '2020-01-01T00:00:00.000Z'");
    expect((await t.ask(code)).status).toBe(403);
    expect((await t.calls())[0]!.status).toBe('waiting');
  });

  it("does not use up a code on an endpoint's copy of web.incoming", async () => {
    const t = await setup();
    const { code } = await begin(t);
    const res = await t.send({ type: 'web.incoming', event_id: 'evt-0', data: { call_id: 42, website_context: code } }, { secret: ENDPOINT_SECRET });
    expect(await res.json()).toEqual({ ok: true });
    expect((await t.ask(code)).status).toBe(200);
  });

  it('keeps the transcript and counts the minutes once, however often it is sent', async () => {
    const t = await setup();
    const { code } = await begin(t);
    await t.ask(code);
    const both = await Promise.all([t.send(ended(), { secret: ENDPOINT_SECRET }), t.send(ended(), { secret: ENDPOINT_SECRET })]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    const [call] = await t.calls();
    expect(call).toMatchObject({ status: 'done', seconds: 90, end_reason: 'user_hangup' });
    expect(JSON.parse(String(call!.transcript))).toEqual([
      { speaker: 'Ada Lee', text: 'Hello, Ada Lee speaking.', at: 0, rep: false },
      { speaker: 'You', text: 'Hi Ada, how do quotes go out today?', at: 2.5, rep: true },
    ]);
    expect(await t.minutes()).toBe(1.5);
  });

  it('ignores a finished call that is not a practice call', async () => {
    const t = await setup();
    expect((await t.send(ended(999))).status).toBe(200);
    expect(await t.minutes()).toBe(0);
  });
});
