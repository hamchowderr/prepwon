/**
 * Monthly caps on the platform's keys: counts per company per month in the
 * control database, defaults from the server's env, a company's own caps in
 * org_limits, and the model meter that refuses calls at the token cap.
 */
import { describe, expect, it } from 'vitest';

import { appNotifier, noticeStore } from '../src/notices/store.ts';
import { CapReachedError, capMessage, usageLimitsFromEnv, usageMeter } from '../src/usage/caps.ts';
import { PUBLIC_URL, signIn, testServer } from './helpers.ts';

async function setup(defaults = { bot_minutes: 60, research_runs: 2, model_tokens: 1000, practice_minutes: null }) {
  const server = await testServer();
  const org = await server.control.createOrg({ name: 'Acme Automation', website: 'https://acme.test' });
  const other = await server.control.createOrg({ name: 'Other Co', website: 'https://other.test' });
  let clock = new Date('2026-12-17T10:00:00Z');
  const usage = usageMeter({ control: server.control, defaults, notify: appNotifier(server.control), now: () => clock });
  const told = async (orgId = org.id) => (await noticeStore(server.control).list(orgId, 'anyone')).filter((n) => n.kind === 'usage_cap').map((n) => n.text);
  return { server, org, other, usage, told, setClock: (d: string) => (clock = new Date(d)) };
}

describe('monthly usage caps', () => {
  it('lets a company use up to its cap, then stops it and tells it once', async () => {
    const t = await setup();
    expect(await t.usage.check(t.org.id, 'research_runs')).toBeNull();
    await t.usage.add(t.org.id, 'research_runs', 1);
    expect(await t.usage.check(t.org.id, 'research_runs')).toBeNull();
    await t.usage.add(t.org.id, 'research_runs', 1);
    const cap = await t.usage.check(t.org.id, 'research_runs');
    expect(cap).toEqual({ kind: 'research_runs', used: 2, limit: 2, message: 'Your company used its 2 reports for this month, so new bookings get no research until January 1.' });
    await t.usage.check(t.org.id, 'research_runs');
    expect(await t.told()).toEqual([cap!.message]);
    // Another company is unaffected.
    expect(await t.usage.check(t.other.id, 'research_runs')).toBeNull();
    expect(await t.told(t.other.id)).toEqual([]);
  });

  it('starts counting again on the 1st of the month, in UTC', async () => {
    const t = await setup();
    await t.usage.add(t.org.id, 'bot_minutes', 60);
    t.setClock('2026-12-31T23:59:59Z');
    expect(await t.usage.check(t.org.id, 'bot_minutes')).not.toBeNull();
    t.setClock('2027-01-01T00:00:00Z');
    expect(await t.usage.check(t.org.id, 'bot_minutes')).toBeNull();
    expect((await t.usage.summary(t.org.id)).items).toEqual([
      { kind: 'bot_minutes', used: 0, limit: 60 },
      { kind: 'research_runs', used: 0, limit: 2 },
      { kind: 'model_tokens', used: 0, limit: 1000 },
    ]);
    // A cap reached again in a new month is told again.
    await t.usage.add(t.org.id, 'bot_minutes', 61);
    await t.usage.check(t.org.id, 'bot_minutes');
    expect(await t.told()).toHaveLength(2);
  });

  it("uses a company's own caps over the defaults; a negative cap means none", async () => {
    const t = await setup();
    await t.server.control.client.execute({
      sql: 'INSERT INTO org_limits (org_id, bot_minutes, research_runs, model_tokens, updated_at) VALUES (?, ?, ?, NULL, ?)',
      args: [t.org.id, 600, -1, '2026-12-17T00:00:00Z'],
    });
    expect(await t.usage.limits(t.org.id)).toEqual({ bot_minutes: 600, research_runs: null, model_tokens: 1000, practice_minutes: null });
    await t.usage.add(t.org.id, 'research_runs', 50);
    expect(await t.usage.check(t.org.id, 'research_runs')).toBeNull();
  });

  it('meters model calls: refused at the token cap, counted after', async () => {
    const t = await setup();
    const meter = t.usage.model(t.org.id);
    await meter.before();
    await meter.after(999);
    await meter.before();
    await meter.after(5);
    await expect(meter.before()).rejects.toBeInstanceOf(CapReachedError);
    expect((await t.usage.used(t.org.id)).model_tokens).toBe(1004);
  });

  it('shows practice minutes once a company used some or has a cap on them', async () => {
    const t = await setup();
    const kinds = async () => (await t.usage.summary(t.org.id)).items.map((i) => i.kind);
    expect(await kinds()).not.toContain('practice_minutes');
    await t.usage.add(t.org.id, 'practice_minutes', 1.5);
    expect((await t.usage.summary(t.org.id)).items.at(-1)).toEqual({ kind: 'practice_minutes', used: 1.5, limit: null });
    await t.server.control.client.execute({ sql: "INSERT INTO org_limits (org_id, practice_minutes, updated_at) VALUES (?, 60, '')", args: [t.other.id] });
    expect((await t.usage.summary(t.other.id)).items.at(-1)).toEqual({ kind: 'practice_minutes', used: 0, limit: 60 });
  });

  it('reads the default caps from the env; unset is no cap', () => {
    expect(usageLimitsFromEnv({ PREPWON_LIMIT_BOT_MINUTES: '300', PREPWON_LIMIT_RESEARCH_RUNS: ' ', PREPWON_LIMIT_MODEL_TOKENS: '0' })).toEqual({
      bot_minutes: 300,
      research_runs: null,
      model_tokens: 0,
      practice_minutes: null,
    });
    expect(() => usageLimitsFromEnv({ PREPWON_LIMIT_BOT_MINUTES: 'lots' })).toThrow('PREPWON_LIMIT_BOT_MINUTES');
    expect(capMessage('bot_minutes', 1200, new Date('2026-02-10T00:00:00Z'))).toBe(
      'Your company used its 1,200 notetaker minutes for this month, so new meetings get no notetaker until March 1.',
    );
  });

  it("shows members this month's use", async () => {
    const server = await testServer({ usage: (control) => usageMeter({ control, defaults: { bot_minutes: 60, research_runs: null, model_tokens: null, practice_minutes: null } }) });
    const org = await server.control.createOrg({ name: 'Acme', website: 'https://acme.test' });
    const rep = await signIn(server, 'rep@acme.test');
    const get = (cookie: string) => server.handlers.usage(new Request(`${PUBLIC_URL}/orgs/${org.id}/usage`, { headers: { cookie } }), org.id);
    expect((await get(rep.cookie)).status).toBe(404);
    await server.control.addMember(org.id, rep.userId, 'member');
    const body = (await (await get(rep.cookie)).json()) as { items: unknown[]; resetsOn: string };
    expect(body.items).toEqual([
      { kind: 'bot_minutes', used: 0, limit: 60 },
      { kind: 'research_runs', used: 0, limit: null },
      { kind: 'model_tokens', used: 0, limit: null },
    ]);
    expect(body.resetsOn).toMatch(/^[A-Z][a-z]+ 1$/);
  });
});
