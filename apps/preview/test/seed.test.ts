import { createHmac } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Client } from '@libsql/client';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { openApi, type PreviewApi } from '../src/api.ts';
import { exampleAccounts } from '../src/composio.ts';
import { fillExample } from '../src/seed.ts';

const dataDir = mkdtempSync(join(tmpdir(), 'prepwon-preview-'));
let api: PreviewApi;
let db: Client;
let orgId: string;
// The cookie of the session the first test opens.
const signed = encodeURIComponent(`token-1.${createHmac('sha256', 'x'.repeat(32)).update('token-1').digest('base64')}`);

const rows = async (sql: string) => (await db.execute(sql)).rows.map((r) => ({ ...r }) as Record<string, unknown>);

beforeAll(async () => {
  const accounts = exampleAccounts();
  api = await openApi({ dataDir, authSecret: 'x'.repeat(32), publicUrl: 'https://preview.example' }, accounts);
  // Better Auth makes this table in the web app; the preview starts that first.
  await api.control.client.execute('CREATE TABLE IF NOT EXISTS auth_user (id TEXT PRIMARY KEY, name TEXT, email TEXT UNIQUE, emailVerified INTEGER, createdAt TEXT, updatedAt TEXT)');
  ({ orgId } = await fillExample(api, accounts));
  db = await api.control.openOrgDb(orgId);
  // The coming calls' reports run on their own, as they do after a real sync.
  await vi.waitFor(async () => {
    const left = await rows("SELECT b.id FROM bookings b LEFT JOIN reports r ON r.booking_id = b.id WHERE b.cancelled_at IS NULL AND COALESCE(r.status, '') != 'ready'");
    if (left.length) throw new Error(`${left.length} reports not ready`);
  }, { timeout: 30_000, interval: 200 });
});

afterAll(() => {
  api.control.close();
  rmSync(dataDir, { recursive: true, force: true });
});

it('knows a person by the cookie the web app gave them, though the preview is on https', async () => {
  const user = (await api.control.client.execute('SELECT id FROM auth_user LIMIT 1')).rows[0]!.id as string;
  const now = new Date().toISOString();
  await api.control.client.execute({
    sql: 'INSERT INTO auth_session (id, token, userId, expiresAt, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)',
    args: ['s1', 'token-1', user, new Date(Date.now() + 86_400_000).toISOString(), now, now],
  });
  const calendars = (cookie: string) => api.app.request(`/orgs/${orgId}/calendars`, { headers: { cookie } });
  expect((await calendars(`better-auth.session_token=${signed}`)).status).toBe(200);
  expect((await calendars('better-auth.session_token=token-1.wrong')).status).toBe(401);
});

it('shares a lead leak audit wherever a follow-up page went out', async () => {
  const [n] = await rows('SELECT (SELECT COUNT(*) FROM follow_ups WHERE published_at IS NOT NULL) AS pages, (SELECT COUNT(*) FROM audits WHERE published_at IS NOT NULL) AS audits');
  expect(n!.audits).toBe(n!.pages);
  for (const { live } of await rows('SELECT live FROM audits')) expect(JSON.parse(String(live))).toMatchObject({ fee: { amount: 500, days: 30 }, fix: { name: expect.any(String) } });
});

it('connects Discord through the preview’s own page', async () => {
  const discord = await api.app.request(`/orgs/${orgId}/notice-channels/discord/connect`, { method: 'POST', headers: { cookie: `better-auth.session_token=${signed}` } });
  expect(discord.status).toBe(200);
  expect(await discord.text()).toContain('tool=Discord');
  expect(await rows("SELECT destination FROM notice_channels WHERE platform = 'discord'")).toEqual([{ destination: 'example-discord' }]);
});

it('gives every call a report whose problems and industry were found', async () => {
  const reports = (await rows('SELECT content FROM reports')).map((r) => JSON.parse(String(r.content)) as { company: { name: string }; industry: string; problems: unknown[]; focus: unknown });
  expect(reports.length).toBeGreaterThanOrEqual(15);
  for (const r of reports) expect({ name: r.company.name, problems: r.problems.length, focus: Boolean(r.focus) }).toEqual({ name: r.company.name, problems: 2, focus: true });
});

it('fills the Deals page with calls of every outcome and two still to record', async () => {
  const stages = Object.fromEntries((await rows('SELECT stage, COUNT(*) AS n FROM deals GROUP BY stage')).map((r) => [r.stage, r.n]));
  expect(stages).toEqual({ open: 3, won: 4, lost: 1, no_show: 1, not_fit: 1 });
  expect(await rows("SELECT b.id FROM bookings b LEFT JOIN deals d ON d.booking_id = b.id WHERE d.booking_id IS NULL AND b.cancelled_at IS NULL AND datetime(b.starts_at) < datetime('now', '-1 hour')")).toHaveLength(2);
});

it('has one deal gone quiet, with an email from its call', async () => {
  expect(await rows('SELECT kind, body FROM later_emails WHERE about IS NULL')).toEqual([{ kind: 'quiet', body: expect.stringContaining('We do not have a list to call.') }]);
  expect(await rows("SELECT text FROM notices WHERE kind = 'deal_quiet'")).toHaveLength(1);
  expect(await rows("SELECT text FROM notices WHERE kind = 'unpaid'")).toEqual([{ text: expect.stringMatching(/has not paid yet\. Call them .* The problem they told you: ./) }]);
});

it('has one client ready for a service they have not bought', async () => {
  const [offer, ...more] = await rows("SELECT about, booking_id FROM later_emails WHERE kind = 'next_offer'");
  expect(more).toEqual([]);
  expect(offer!.about).toBe('Speed to Lead');
  expect(await rows("SELECT link FROM notices WHERE kind = 'next_offer'")).toEqual([{ link: `/app/report/${offer!.booking_id}` }]);
});

it('writes notes, a review and a follow-up page for the recorded calls', async () => {
  const notes = await rows('SELECT status, review_status, follow_up, error FROM call_notes');
  expect(notes.filter((n) => n.status === 'ready')).toHaveLength(8);
  expect(notes.filter((n) => n.status === 'failed')).toHaveLength(2);
  expect(notes.filter((n) => n.review_status === 'ready')).toHaveLength(7);
  // Each problem is shown with the question that found it, whatever order the report put them in.
  for (const { review } of await rows('SELECT review FROM call_notes WHERE review IS NOT NULL'))
    for (const p of (JSON.parse(String(review)) as { problems: { question: string; found: { rep: string } }[] }).problems) expect(p.found.rep).toBe(p.question);
  const pages = await rows('SELECT status, accepted_name, email_subject FROM follow_ups');
  expect(pages.filter((p) => p.status === 'published').length).toBeGreaterThanOrEqual(4);
  expect(pages.filter((p) => p.accepted_name)).toHaveLength(2);
  expect(pages.every((p) => p.email_subject)).toBe(true);
});

it('takes the coming calls from the calendar, and only the sales calls', async () => {
  const [calendar] = await api.calendars.list(orgId, null);
  const events = await api.calendars.upcoming(orgId, calendar!);
  expect(events.length).toBeGreaterThan(10);
  const coming = await rows("SELECT payload, cancelled_at FROM bookings WHERE datetime(starts_at) > datetime('now')");
  expect(coming.filter((b) => !b.cancelled_at).length).toBeGreaterThanOrEqual(4);
  expect(coming.filter((b) => b.cancelled_at)).toHaveLength(1);
});

it('has practice calls to look back on and a call going on now', async () => {
  const practice = await rows('SELECT review_status FROM practice_calls');
  expect(practice.filter((p) => p.review_status === 'ready')).toHaveLength(8);
  const [live] = await rows('SELECT state FROM live_calls');
  expect((JSON.parse(String(live!.state)) as { transcript: unknown[] }).transcript.length).toBeGreaterThanOrEqual(7);
});

it('uses made-up addresses only', async () => {
  const text = JSON.stringify(await rows('SELECT payload, prospect_email, prospect_website FROM bookings'));
  for (const [host] of text.matchAll(/(?<=@|:\/\/)[a-z0-9.-]+/g)) expect(host).toMatch(/\.example$|^meet\.google\.com$/);
});
