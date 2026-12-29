/** Live calls: a recorded call replayed through the bot's webhook, the rep's view and the prospect's screen. */
import { createHash } from 'node:crypto';

import { confirmStore, type ControlDb } from '@prepwon/db';
import { AFTER_YES, askingNow, funnel, HALF_TIME, OPENING, PLAN_MISSING, PLAN_SCORE, PUSHBACKS, REAL_EXAMPLE, SET_A_DAY, TRIED_BEFORE, WHO_ELSE } from '@prepwon/domain';
import { describe, expect, it } from 'vitest';

import { agentExtractor, promptFor } from '../src/live/extract.ts';
import { screenToken } from '../src/live/handlers.ts';
import { EXTRACTION_FAILED, type LiveCalls, liveCalls } from '../src/live/service.ts';
import type { FindPlaybook, ServiceOption } from '../src/report/build.ts';
import { PUBLIC_URL, SECRET, signIn, testServer, tick } from './helpers.ts';

const HOOK = 'hook-secret-for-the-booking-bot';
const CAL_HOOK = 'hook-secret-for-the-calendar-bot';
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

/** One line of a Recall `transcript.data` event. */
const said = (id: number, name: string, text: string, at: number, isHost = false) => ({
  event: 'transcript.data',
  data: {
    bot: { id: 'bot-1' },
    data: { participant: { id, name, is_host: isHost }, words: text.split(' ').map((w, i) => ({ text: w, start_timestamp: { relative: at + i * 0.3 } })) },
  },
});
const speech = (id: number, name: string, on: boolean, at: number) => ({
  event: on ? 'participant_events.speech_on' : 'participant_events.speech_off',
  data: { bot: { id: 'bot-1' }, data: { participant: { id, name }, timestamp: { relative: at } } },
});

const REP = (text: string, at: number) => said(1, 'Sam Rivera', text, at, true);
const PROSPECT = (text: string, at: number) => said(2, 'Dana Owner', text, at);

/** A recorded discovery call with a roofer, in three parts; the model reads each part once. */
const RECORDING = [
  [
    REP('Thanks for booking. What are you hoping to get to this year?', 1),
    PROSPECT('We want to hit about two million in revenue, so I can hire a second crew.', 6),
  ],
  [
    REP('Got it. How many enquiries come in a month?', 14),
    PROSPECT('Around 60 calls a month, and maybe one in five turn into a job.', 18),
  ],
  [
    REP('And a typical job?', 26),
    PROSPECT('Around six grand a job, people rarely come back, and we keep about 25 cents on the dollar.', 29),
    PROSPECT('Honestly half the calls go to voicemail and nobody calls back. What would fixing that be worth to us?', 38),
  ],
];

/** The org's roofing playbook and two priced services; the third has no price, so it is no offer. */
const playbookWith = (...extra: ServiceOption[]): FindPlaybook => async (_orgId, industry) => ({
  playbook: industry === 'Roofing' ? { name: 'Roofing', values: { leads: 600, conv: 0.25, tx: 1, sale: 9000, margin: 0.3 } } : null,
  services: [
    { id: 'sv1', name: 'Missed-Call Text Back', lever: 'conv', price: 3000 },
    { id: 'sv2', name: 'Review Requests', lever: 'leads', price: 1500 },
    { id: 'sv3', name: 'Reactivation', lever: 'tx', price: null },
    ...extra,
  ],
});

async function setup(options: { extract?: Parameters<typeof liveCalls>[0]['extract']; services?: ServiceOption[]; findPlaybook?: FindPlaybook; now?: () => Date } = {}) {
  const findPlaybook = options.findPlaybook ?? playbookWith(...(options.services ?? []));
  let live!: LiveCalls;
  const server = await testServer({
    live: (control: ControlDb) => (live = liveCalls({ control, extract: options.extract ?? agentExtractor(), findPlaybook, now: options.now, debounceMs: 60_000 })),
  });
  const org = await server.control.createOrg({ name: 'Acme Automation', website: 'https://www.acme-automation.test' });
  const owner = await signIn(server, 'owner@acme-automation.test');
  const rep = await signIn(server, 'sam@acme-automation.test', 'Sam Rivera');
  const otherRep = await signIn(server, 'kim@acme-automation.test');
  const stranger = await signIn(server, 'other@else.test');
  await server.control.addMember(org.id, owner.userId, 'owner');
  await server.control.addMember(org.id, rep.userId, 'member');
  await server.control.addMember(org.id, otherRep.userId, 'member');

  const db = await server.control.openOrgDb(org.id);
  const at = '2026-12-17T10:00:00Z';
  const payload = { prospectEmail: 'dana@roofing.test', prospectName: 'Dana Owner', website: 'https://roofing.test', meetingUrl: 'https://meet.google.com/abc-defg-hij', startAt: at };
  await db.execute({ sql: 'INSERT INTO bookings (id, created_at, payload) VALUES (?, ?, ?)', args: ['bk1', at, JSON.stringify(payload)] });
  await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r1', 'bk1', 'ready', ?, ?, ?)", args: [JSON.stringify({ industry: 'Roofing' }), at, at] });
  await db.execute({ sql: "INSERT INTO calls (id, booking_id, status, bot_id, hook_secret, created_at) VALUES ('call1', 'bk1', 'scheduled', 'bot-1', ?, ?)", args: [sha256(HOOK), at] });
  await db.execute({ sql: "INSERT INTO calendars (id, user_id, platform, status, created_at, updated_at) VALUES ('cal1', ?, 'google_calendar', 'connected', ?, ?)", args: [rep.userId, at, at] });
  await db.execute({
    sql: "INSERT INTO calendar_bots (id, event_id, calendar_id, status, bot_id, hook_secret, created_at, updated_at) VALUES ('cb1', 'ev1', 'cal1', 'scheduled', 'bot-2', ?, ?, ?)",
    args: [sha256(CAL_HOOK), at, at],
  });

  const post = (callId: string, body: unknown, token = callId === 'cb1' ? CAL_HOOK : HOOK) =>
    server.handlers.transcript(new Request(`${PUBLIC_URL}/orgs/${org.id}/calls/${callId}/transcript?token=${token}`, { method: 'POST', body: JSON.stringify(body) }), org.id, callId);
  const view = async (who: { cookie: string } | null, callId = 'call1') => {
    const res = await server.handlers.call(new Request(`${PUBLIC_URL}/orgs/${org.id}/calls/${callId}/live`, { headers: who ? { cookie: who.cookie } : {} }), org.id, callId, 'view');
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };
  const math = (who: { cookie: string }, show: unknown, callId = 'call1') =>
    server.handlers.call(
      new Request(`${PUBLIC_URL}/orgs/${org.id}/calls/${callId}/math`, { method: 'POST', headers: { cookie: who.cookie, 'content-type': 'application/json' }, body: JSON.stringify({ show }) }),
      org.id,
      callId,
      'math',
    );
  const better = async (who: { cookie: string }, show: unknown) =>
    (await server.handlers.call(
      new Request(`${PUBLIC_URL}/orgs/${org.id}/calls/call1/better`, { method: 'POST', headers: { cookie: who.cookie, 'content-type': 'application/json' }, body: JSON.stringify({ show }) }),
      org.id,
      'call1',
      'better',
    )).status;
  const screen = async (token = screenToken(SECRET, org.id, 'call1'), callId = 'call1') => {
    const res = await server.handlers.screen(new Request(`${PUBLIC_URL}/orgs/${org.id}/calls/${callId}/screen?token=${encodeURIComponent(token)}`), org.id, callId, false);
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };
  const ref = async (callId = 'call1') => (await live.find(org.id, callId))!;
  return { server, org, owner, rep, otherRep, stranger, post, view, math, better, screen, live: () => live, ref };
}

describe('live call replay', () => {
  it('uses the numbers of the kind of business the report saved, and marks an unpublished one unknown', async () => {
    const kinds: unknown[] = [];
    const t = await setup({
      findPlaybook: async (_orgId, _industry, kind) => {
        kinds.push(kind);
        return { playbook: { name: 'Roofing', values: { leads: null, conv: 0.4, tx: 1, sale: 17631, margin: null } }, services: [] };
      },
    });
    const db = await t.server.control.openOrgDb(t.org.id);
    await db.execute({ sql: "UPDATE reports SET content = ? WHERE id = 'r1'", args: [JSON.stringify({ industry: 'Roofing', variant: 'Insurance Claims' })] });
    const { body } = await t.view(t.rep);
    // The desktop window gets the same question as text, and a list to go through when nothing is recorded.
    expect(body.beside.now).toEqual(askingNow(body as Parameters<typeof askingNow>[0]));
    expect(body.beside.numbers).toHaveLength(5);
    expect(body.beside.byHand.map((q: { ask: string }) => q.ask)).toContain(WHO_ELSE.ask);
    expect((await t.screen()).body).not.toHaveProperty('beside');
    expect(kinds).toEqual([{ variant: 'Insurance Claims' }]);
    expect(body.board.map((b: { lever: string; value: number | null }) => [b.lever, b.value])).toEqual([['leads', null], ['conv', 0.4], ['tx', 1], ['sale', 17631], ['margin', null]]);
    expect(body.offers).toEqual([]);
  });

  it('estimates past customers from the years the report found, and shows none when it found no start year', async () => {
    const t = await setup({
      findPlaybook: async () => ({ playbook: { name: 'Roofing', values: { leads: 600, conv: 0.2, tx: 1, sale: 9000, margin: 0.3 } }, services: [] }),
    });
    expect((await t.view(t.rep)).body.pastCustomers).toBeNull();
    const db = await t.server.control.openOrgDb(t.org.id);
    await db.execute({ sql: "UPDATE reports SET content = ? WHERE id = 'r1'", args: [JSON.stringify({ industry: 'Roofing', yearsInBusiness: 14 })] });
    expect((await t.view(t.rep)).body.pastCustomers).toEqual({ low: 840, high: 1700, years: 14, said: false });
    expect(JSON.stringify((await t.screen()).body)).not.toContain('pastCustomers');
  });

  it('updates the numbers, the gap and the next question as a recorded call plays', async () => {
    const t = await setup();
    const seen: Record<string, any>[] = [];
    for (const part of RECORDING) {
      for (const event of part) expect((await t.post('call1', event)).status).toBe(200);
      await t.live().flush(t.org.id, 'call1', await t.ref());
      seen.push((await t.view(t.rep)).body);
    }

    // After the goal: no numbers yet, the next question asks why.
    expect(seen[0]!.goal).toEqual({ amount: 2_000_000, why: 'to hire a second crew' });
    expect(seen[0]!.said).toEqual({});
    expect(seen[0]!.steps[seen[0]!.step]).toBe('Why It Matters');
    expect(seen[0]!.askNext.question).toMatch(/second crew/);

    // Leads and conversion come in, normalized by the model; the goal stays.
    expect(seen[1]!.said.leads).toMatchObject({ value: 720, quote: 'around 60 calls a month' });
    expect(seen[1]!.said.conv.value).toBe(0.2);
    expect(seen[1]!.goal.amount).toBe(2_000_000);
    expect(seen[1]!.estimated).toBe(true);

    // The rest arrive; code drops the misheard 900 purchases a year, so tx stays the playbook's estimate.
    const last = seen[2]!;
    expect(Object.keys(last.said).sort()).toEqual(['conv', 'leads', 'margin', 'sale']);
    expect(last.gap).toEqual({ lever: 'conv', evidence: 'half the calls go to voicemail and nobody calls back' });
    expect(last.steps[last.step]).toBe('Pick The Fix');
    expect(last.moneyQuestion.text).toBe('What would fixing that be worth to us?');
    expect(last.estimated).toBe(true);

    // The formula runs in code on what they said, with the playbook's tx (1) for the missing number.
    const conv = last.board.find((b: { lever: string }) => b.lever === 'conv');
    expect(conv).toMatchObject({ value: 0.2, said: true, weakest: true });
    expect(conv.gain).toBeCloseTo(720 * 0.2 * 0.1 * 1 * 6000 * 0.25);
    expect(last.board.find((b: { lever: string }) => b.lever === 'tx')).toMatchObject({ value: 1, said: false });

    // Only priced services are offers; the confirmed gap's fix comes first.
    expect(last.offers.map((o: { offer: { name: string }; fit: string }) => [o.offer.name, o.fit])).toEqual([
      ['Missed-Call Text Back', 'strong'],
      ['Review Requests', 'possible'],
    ]);
    expect(last.offers[0].offer).toEqual({ id: 'sv1', name: 'Missed-Call Text Back', lever: 'conv', price: 3000, monthly: null });

    // The rep's lines are labelled from the meeting host; the transcript keeps every line in order.
    expect(last.transcript.map((l: { rep: boolean }) => l.rep)).toEqual([true, false, true, false, true, false, false]);
    expect(last.prospect).toBe('Dana Owner');
  });

  it('shows the rep a question back when the owner wants to think about it, and drops words nobody said', async () => {
    const t = await setup();
    await t.math(t.rep, true);
    await t.post('call1', REP('Setting that up is 3,000 dollars. Shall we start?', 1));
    await t.post('call1', PROSPECT('Sounds good, but let me think about it.', 6));
    await t.live().flush(t.org.id, 'call1', await t.ref());
    const { pushback } = (await t.view(t.rep)).body;
    expect(pushback).toEqual({ kind: 'think', name: PUSHBACKS.think.name, ask: PUSHBACKS.think.ask, quote: 'let me think about it', at: 6, team: false });
    // Once the org saves its own answer to that kind, it takes the place of the standard question.
    const db = await t.server.control.openOrgDb(t.org.id);
    await db.execute("INSERT INTO team_answers (kind, answer, saved_by, saved_at) VALUES ('think', 'What part is still open for you?', 'u1', 'x')");
    expect((await t.view(t.rep)).body.pushback).toMatchObject({ ask: 'What part is still open for you?', team: true });
    // What they wrote on the booking form is on the rep's report alone.
    await db.execute({ sql: "UPDATE bookings SET form_answers = ? WHERE id = 'bk1'", args: [JSON.stringify([{ question: 'What do you need help with?', answer: 'Our crews sit idle' }])] });
    // The model also reported a price pushback in words that are not in the call.
    expect((await t.live().state(t.org.id, 'call1', await t.ref())).pushbacks).toHaveLength(1);
    const { status, body } = await t.screen();
    expect(status).toBe(200);
    expect(JSON.stringify(body)).not.toMatch(/push|think about|need help with|sit idle/i);
  });

  it("opens with the team's three lines until the call moves on, and an edit counts from the next call", async () => {
    const t = await setup();
    const opening = async (method: string, who: { cookie: string }, lines?: object) => {
      const res = await t.server.handlers.company(new Request(`${PUBLIC_URL}/orgs/${t.org.id}/company/opening`, { method, headers: { cookie: who.cookie }, body: lines && JSON.stringify({ lines }) }), t.org.id, 'opening');
      return { status: res.status, body: (await res.json()) as any };
    };
    const own = { purpose: OPENING.purpose.line, pen: ' ', booked: ' What was going on when you booked? ' };
    expect((await opening('PUT', t.rep, own)).status).toBe(403);
    expect((await opening('PUT', t.owner, { ...own, pen: 'x'.repeat(301) })).status).toBe(400);
    // The booking's call has begun with the standard lines.
    await t.post('call1', RECORDING[0]![0]!);
    expect((await opening('PUT', t.owner, own)).body).toEqual({ lines: { booked: 'What was going on when you booked?' } });
    expect((await opening('GET', t.rep)).body).toEqual({ lines: { booked: 'What was going on when you booked?' } });
    const lines = async (callId: string) => (await t.view(t.rep, callId)).body.opening?.map((l: { line: string }) => l.line) ?? null;
    expect(await lines('call1')).toEqual([OPENING.purpose.line, OPENING.pen.line, OPENING.booked.line]);
    expect(await lines('cb1')).toEqual([OPENING.purpose.line, OPENING.pen.line, 'What was going on when you booked?']);

    await t.post('call1', RECORDING[0]![1]!);
    await t.live().flush(t.org.id, 'call1', await t.ref());
    expect(await lines('call1')).toBeNull();
    await t.math(t.rep, true);
    expect(JSON.stringify((await t.screen()).body)).not.toMatch(/pen and paper|opening/);
  });

  it('tells the model when a line may be either side of the table', async () => {
    const t = await setup();
    const s = await t.live().state(t.org.id, 'call1', await t.ref());
    const prompt = promptFor({ ...s, transcript: [{ speaker: 'In The Room', text: 'We get 40 leads a month.', at: 1, rep: false }, { speaker: 'Dana', text: 'Yes.', at: 2, rep: false }] }, 2);
    expect(prompt).toContain('IN THE ROOM: We get 40 leads a month.');
    expect(prompt).toContain('PROSPECT (Dana): Yes.');
  });

  it('starts with what the rep confirmed by phone, asks none of it again, and shows the prospect no note', async () => {
    const t = await setup();
    const db = await t.server.control.openOrgDb(t.org.id);
    await confirmStore(db).save('bk1', { ticked: ['booked', 'enquiries', 'decider'], notes: { booked: 'Two missed leaks', decider: 'Only him' }, enquiries: { count: 40, per: 'week' } }, 'u1');
    const first = (await t.view(t.rep)).body;
    expect(first.confirmed.map((c: { answer: string }) => c.answer)).toEqual(['Two missed leaks', 'About 40 a week', 'Only him']);
    expect(first.opening.map((l: { key: string }) => l.key)).toEqual(['purpose', 'pen']);
    expect(first.said.leads.value).toBe(2080);
    // The fix is being picked, and who decides is not asked.
    await t.post('call1', REP('So fixing the missed calls comes first?', 1));
    await t.post('call1', PROSPECT('Yes, that one.', 5));
    await t.live().flush(t.org.id, 'call1', await t.ref());
    expect((await t.view(t.rep)).body).toMatchObject({ askNow: null, decider: null });
    const prompt = promptFor(await t.live().state(t.org.id, 'call1', await t.ref()), 2);
    expect(prompt).toContain('"Why They Booked":"Two missed leaks"');
    expect(prompt).not.toMatch(/Still to ask, in order: enquiries/);
    await t.math(t.rep, true);
    const { body } = await t.screen();
    expect(body.funnel).toEqual([{ key: 'enquiries', value: 40, per: 'week', quote: '' }]);
    expect(JSON.stringify(body)).not.toMatch(/leaks|Only him|confirmed/);
  });

  it.each([
    ['comparing', 'Shall we get the first one going?', 'We are talking to two other companies.'],
    ['crm', 'Would you start with the text back?', 'Our CRM already does that.'],
    ['breakdown', 'All of it is 3,000 dollars.', 'Can you break that down for me?'],
    // A cheaper tool is not another company.
    ['cheaper', 'So we would set it up for you?', 'There is a cheaper tool that does this.'],
  ] as const)('answers a %s pushback with its own question', async (kind, rep, owner) => {
    const t = await setup();
    await t.post('call1', REP(rep, 1));
    await t.post('call1', PROSPECT(owner, 6));
    await t.live().flush(t.org.id, 'call1', await t.ref());
    expect((await t.view(t.rep)).body.pushback).toMatchObject({ kind, name: PUSHBACKS[kind].name, ask: PUSHBACKS[kind].ask });
  });

  it('asks a second question when the answer to “let me think about it” is vague, and only then', async () => {
    const after = async (rep: string, owner: string) => {
      const t = await setup();
      const part = async (...lines: ReturnType<typeof said>[]) => {
        for (const l of lines) await t.post('call1', l);
        await t.live().flush(t.org.id, 'call1', await t.ref());
        return (await t.view(t.rep)).body.pushback;
      };
      expect((await part(REP('Setting that up is 3,000 dollars. Shall we start?', 1), PROSPECT('Sounds good, but let me think about it.', 6))).ask).toBe(PUSHBACKS.think.ask);
      return part(REP(rep, 12), PROSPECT(owner, 18));
    };
    expect(await after('Of course. What do you want to think over?', 'I just need some time with it.')).toMatchObject({ kind: 'think', quote: 'I just need some time with it', ask: PUSHBACKS.think.then });
    expect(await after('Fair. What do you want to think over?', 'It is the price.')).toMatchObject({ kind: 'price', ask: PUSHBACKS.price.ask });
  });

  it('suggests asking who else decides, keeps the answer, and never suggests it again', async () => {
    const t = await setup();
    const part = async (...lines: ReturnType<typeof said>[]) => {
      for (const l of lines) await t.post('call1', l);
      await t.live().flush(t.org.id, 'call1', await t.ref());
      return (await t.view(t.rep)).body;
    };
    expect((await part(REP('So fixing the missed calls comes first?', 1), PROSPECT('Yes, that one.', 5))).askNow).toEqual(WHO_ELSE);
    const after = await part(REP('Besides you, who else has a say in a decision like this?', 9), PROSPECT('My brother, he owns half of it.', 13));
    expect(after).toMatchObject({ askNow: null, decider: { role: 'brother', quote: 'My brother, he owns half of it' } });
    expect(promptFor(await t.live().state(t.org.id, 'call1', await t.ref()), 4)).toContain('"decider":"brother"');
    await t.math(t.rep, true);
    expect(JSON.stringify((await t.screen()).body)).not.toMatch(/brother|say in a decision/);
  });

  it('asks what has to happen after a yes, keeps the step and who handles it, and never asks again', async () => {
    const t = await setup();
    const part = async (...lines: ReturnType<typeof said>[]) => {
      for (const l of lines) await t.post('call1', l);
      await t.live().flush(t.org.id, 'call1', await t.ref());
      return (await t.view(t.rep)).body;
    };
    expect((await part(REP('So the plan starts with the missed calls. Who signs it off?', 1), PROSPECT('It is just me.', 5))).askNow).toEqual(AFTER_YES);
    const after = await part(REP('If you say yes, what has to happen on your side before we can start?', 9), PROSPECT('Our lawyer reads the contract first.', 13));
    // The model also reported a step in words that are not in the call.
    expect(after).toMatchObject({ askNow: null, afterYes: [{ step: 'contract review', who: 'their lawyer', quote: 'Our lawyer reads the contract first' }] });
    expect(promptFor(await t.live().state(t.org.id, 'call1', await t.ref()), 4)).toContain('"afterYes":["contract review"]');
    await t.math(t.rep, true);
    expect(JSON.stringify((await t.screen()).body)).not.toMatch(/lawyer|before we can start/);
  });

  it('asks for the last time a general problem happened, keeps the example, and never asks again', async () => {
    const t = await setup();
    const part = async (...lines: ReturnType<typeof said>[]) => {
      for (const l of lines) await t.post('call1', l);
      await t.live().flush(t.org.id, 'call1', await t.ref());
      return (await t.view(t.rep)).body;
    };
    expect((await part(REP('What goes wrong when the crews are out?', 1), PROSPECT('We miss a lot of calls.', 5))).askNow).toEqual(REAL_EXAMPLE);
    const after = await part(REP('When was the last time that happened?', 9), PROSPECT('Last Tuesday a lady rang about a leak and booked someone else.', 13));
    expect(after).toMatchObject({ askNow: TRIED_BEFORE, example: { quote: 'Last Tuesday a lady rang about a leak and booked someone else' } });
    expect(promptFor(await t.live().state(t.org.id, 'call1', await t.ref()), 4)).toContain('"example":"Last Tuesday a lady');
    await t.math(t.rep, true);
    expect(JSON.stringify((await t.screen()).body)).not.toMatch(/miss a lot|leak/);

    // What they tried comes next: kept in their words, known to the reader, never asked again or shown to them.
    const last = await part(REP('What have you tried for this, what worked and what did not?', 20), PROSPECT('We paid an answering service and they got the addresses wrong.', 26));
    expect(last).toMatchObject({ askNow: null, tried: { quote: 'We paid an answering service and they got the addresses wrong', at: 26 } });
    expect(promptFor(await t.live().state(t.org.id, 'call1', await t.ref()), 6)).toContain('"tried":"We paid an answering service');
    expect(JSON.stringify((await t.screen()).body)).not.toMatch(/answering service|tried/);
  });

  it('checks how the plan sounds between the fix and the price, and shows none of it to the prospect', async () => {
    const t = await setup();
    const part = async (...lines: ReturnType<typeof said>[]) => {
      for (const l of lines) await t.post('call1', l);
      await t.live().flush(t.org.id, 'call1', await t.ref());
      return (await t.view(t.rep)).body;
    };
    expect((await part(REP('Shall we start with the calls that ring out?', 1), PROSPECT('Yes, start with those.', 5))).askNow).toEqual(PLAN_SCORE);
    expect((await part(REP(PLAN_SCORE.ask, 9), PROSPECT('Probably a seven.', 13))).askNow).toEqual(PLAN_MISSING);
    const after = await part(REP(PLAN_MISSING.ask, 17), PROSPECT('I want to know my crew will use it.', 21));
    expect(after).toMatchObject({ askNow: WHO_ELSE, rating: { score: 7, quote: 'Probably a seven' }, missing: { quote: 'I want to know my crew will use it' }, price: null });
    expect(promptFor(await t.live().state(t.org.id, 'call1', await t.ref()), 6)).toContain('"rating":7,"missing":"I want to know my crew will use it"');
    await t.math(t.rep, true);
    expect(JSON.stringify((await t.screen()).body)).not.toMatch(/seven|crew|rating|out of 10/);
  });

  it('drops the check once the rep has said the price', async () => {
    const t = await setup();
    for (const l of [REP('Shall we start with the calls that ring out?', 1), PROSPECT('Yes, start with those.', 5)]) await t.post('call1', l);
    await t.live().flush(t.org.id, 'call1', await t.ref());
    await t.post('call1', REP('It comes to three thousand to set up.', 9));
    await t.live().flush(t.org.id, 'call1', await t.ref());
    expect((await t.view(t.rep)).body).toMatchObject({ askNow: WHO_ELSE, price: { quote: 'It comes to three thousand to set up' }, fix: { quote: 'Yes, start with those' } });
  });

  it('settles the report’s likely pushbacks one at a time before a price is named', async () => {
    const t = await setup();
    const db = await t.server.control.openOrgDb(t.org.id);
    const pushbacks = [{ kind: 'cheaper', why: 'They already use Jobber.' }, { kind: 'staff', why: 'They are hiring now.' }];
    await db.execute({ sql: "UPDATE reports SET content = json_set(content, '$.pushbacks', json(?)) WHERE booking_id = 'bk1'", args: [JSON.stringify(pushbacks)] });
    const part = async (...lines: ReturnType<typeof said>[]) => {
      for (const l of lines) await t.post('call1', l);
      await t.live().flush(t.org.id, 'call1', await t.ref());
      return (await t.view(t.rep)).body.askNow?.ask;
    };
    expect(await part(REP('So most of the calls ring out?', 1), PROSPECT('Yes, most of them.', 5), REP(TRIED_BEFORE.ask, 6))).toBe(PUSHBACKS.cheaper.early);
    expect(promptFor(await t.live().state(t.org.id, 'call1', await t.ref()), 3)).toContain('Likely pushbacks still to settle:\ncheaper: ');
    // The owner answered about the first; the words given for the second were never said.
    expect(await part(REP('Has anyone tried to fix this before?', 9), PROSPECT('My nephew set up an app and nobody opened it.', 13))).toBe(PUSHBACKS.staff.early);
    expect(promptFor(await t.live().state(t.org.id, 'call1', await t.ref()), 5)).not.toContain('cheaper: ');
    await t.math(t.rep, true);
    expect(JSON.stringify((await t.screen()).body)).not.toMatch(/Jobber|hiring|cheaper/);
  });

  it('asks for a day when five minutes are left and none is agreed', async () => {
    let now = new Date('2026-12-17T10:24:00Z');
    const t = await setup({ now: () => now });
    const db = await t.server.control.openOrgDb(t.org.id);
    await t.post('call1', PROSPECT('That sounds about right.', 5));
    // The calendar gave no end, so nothing is said about time.
    now = new Date('2026-12-17T10:26:00Z');
    expect((await t.view(t.rep)).body.askNow).toBeNull();
    await db.execute("UPDATE calendar_bots SET booking_id = 'bk1', ends_at = '2026-12-17T10:30:00Z' WHERE id = 'cb1'");
    expect((await t.view(t.rep)).body.askNow).toEqual(SET_A_DAY);
    expect((await t.view(t.rep, 'cb1')).body.askNow).toEqual(SET_A_DAY);
    now = new Date('2026-12-17T10:20:00Z');
    expect((await t.view(t.rep)).body.askNow).toBeNull();
    await t.math(t.rep, true);
    now = new Date('2026-12-17T10:26:00Z');
    expect(JSON.stringify((await t.screen()).body)).not.toMatch(/next step|pick this up/i);

    await t.post('call1', REP('Can I walk you through the plan on Thursday at two?', 9));
    await t.post('call1', PROSPECT('Thursday at two works.', 13));
    await t.live().flush(t.org.id, 'call1', await t.ref());
    const { body } = await t.view(t.rep);
    expect(body.nextStep).toEqual({ quote: 'Thursday at two works', at: 13 });
    expect(body.askNow).not.toEqual(SET_A_DAY);
  });

  it('says so when half the booked time is gone and no fix is picked', async () => {
    let now = new Date('2026-12-17T10:16:00Z');
    const t = await setup({ now: () => now });
    const db = await t.server.control.openOrgDb(t.org.id);
    await t.post('call1', PROSPECT('That sounds about right.', 5));
    // An end without a start gives no length.
    await db.execute("UPDATE calendar_bots SET booking_id = 'bk1', ends_at = '2026-12-17T10:30:00Z' WHERE id = 'cb1'");
    expect((await t.view(t.rep)).body.askNow).toBeNull();
    await db.execute("UPDATE calendar_bots SET starts_at = '2026-12-17T10:00:00Z' WHERE id = 'cb1'");
    expect((await t.view(t.rep)).body.askNow.name).toBe(HALF_TIME);
    now = new Date('2026-12-17T10:14:00Z');
    expect((await t.view(t.rep)).body.askNow).toBeNull();
    now = new Date('2026-12-17T10:21:00Z');
    expect((await t.view(t.rep)).body.askNow).toBeNull();
  });

  it('knows who else decides, and the steps after the yes, from an earlier call', async () => {
    const t = await setup();
    const db = await t.server.control.openOrgDb(t.org.id);
    await db.execute("UPDATE bookings SET prospect_email = 'dana@roofing.test', starts_at = '2026-12-17T10:00:00Z' WHERE id = 'bk1'");
    await db.execute("INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at) VALUES ('bk0', 'x', '{}', 'dana@roofing.test', '2026-12-10T10:00:00Z')");
    const notes = JSON.stringify({ answered: [{ question: WHO_ELSE.ask, answer: 'Just me' }, { question: TRIED_BEFORE.ask, answer: 'An answering service' }], afterYes: [{ step: 'contract review', who: null, quote: 'our lawyer reads it' }] });
    await db.execute({ sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, notes, created_at, updated_at) VALUES ('call0', 'booking', 'bk0', 'bot-0', 'ready', ?, 'x', 'x')", args: [notes] });
    expect((await t.view(t.rep)).body).toMatchObject({ decider: { role: null, quote: 'Just me', at: 0 }, tried: { quote: 'An answering service', at: 0 }, afterYes: [{ step: 'contract review' }] });
  });

  it('starts a second call with the numbers from the first, so they are not asked again', async () => {
    const t = await setup();
    const db = await t.server.control.openOrgDb(t.org.id);
    await db.execute("UPDATE bookings SET prospect_email = 'dana@roofing.test', starts_at = '2026-12-17T10:00:00Z' WHERE id = 'bk1'");
    await db.execute("INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at) VALUES ('bk0', 'x', '{}', 'dana@roofing.test', '2026-12-10T10:00:00Z')");
    await db.execute("INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at) VALUES ('bk2', 'x', '{}', 'dana@roofing.test', '2026-12-18T10:00:00Z')");
    await db.execute("UPDATE calendar_bots SET booking_id = 'bk2' WHERE id = 'cb1'");
    await db.execute("INSERT INTO calls (id, booking_id, status, created_at) VALUES ('call0', 'bk0', 'scheduled', 'x')");
    await db.execute({ sql: "INSERT INTO live_calls (id, source, state, created_at, updated_at) VALUES ('call0', 'booking', ?, 'x', 'x')", args: [JSON.stringify({ problem: { quote: 'We miss a lot of calls', at: 30 }, said: { leads: { value: 720, quote: '60 a month', at: 40 } }, funnel: { enquiries: { value: 60, per: 'month', quote: '60 a month', at: 40 }, urgency: { value: 8, quote: 'an eight', at: 50 } } })] });
    for (const id of ['call1', 'cb1']) {
      const { body } = await t.view(t.rep, id);
      expect(body.said).toEqual({ leads: { value: 720, quote: '60 a month', at: 0 } });
      expect(body.funnel.rows[0]).toEqual({ key: 'enquiries', value: 60, per: 'month' });
      expect(body.urgency).toBeNull();
      expect(body.recap.map((l: { line: string }) => l.line)).toEqual(['Last time I heard this: ‘We miss a lot of calls.’', 'These are the numbers I wrote down: 60 enquiries a month.', 'Is that still right, or has anything changed since then?']);
      expect(body.opening).toBeNull();
      expect(body.board.find((b: { lever: string }) => b.lever === 'leads')).toMatchObject({ value: 720, said: true });
    }
    expect(JSON.stringify((await t.screen()).body)).not.toMatch(/miss a lot|wrote down/);

    // They correct it: the new count is used from then on, and the recap is over.
    await t.post('call1', REP('Is that still right, or has anything changed?', 5));
    await t.post('call1', PROSPECT('It is more like 80 a month now.', 9));
    await t.live().flush(t.org.id, 'call1', await t.ref());
    const { body } = await t.view(t.rep);
    expect(body).toMatchObject({ recap: null, said: { leads: { value: 960, quote: 'It is more like 80 a month now', at: 9 } } });
    expect(body.funnel.rows[0]).toEqual({ key: 'enquiries', value: 80, per: 'month' });
  });

  it('offers a service with only a monthly price, and leaves out one with no price', async () => {
    const t = await setup({
      services: [
        { id: 'm1', name: 'Voice Agent', lever: 'conv', price: null, monthly: 497 },
        { id: 'm2', name: 'Online Booking', lever: 'conv', price: null, monthly: null },
      ],
    });
    const offers = (await t.view(t.rep)).body.offers.filter((o: { offer: { id: string } }) => o.offer.id.startsWith('m'));
    expect(offers.map((o: { offer: { name: string; monthly: number }; paybackDays: number | null }) => [o.offer.name, o.offer.monthly, o.paybackDays])).toEqual([['Voice Agent', 497, null]]);
  });

  it('ranks a fix by what its stage wins back, not by its price', async () => {
    const t = await setup({
      findPlaybook: async () => ({
        playbook: { name: 'Roofing', templateId: 'roofing', kind: null, values: { leads: 600, conv: 0.25, tx: 1, sale: 9000, margin: 0.3 } },
        services: [
          { id: 'reviews', name: 'Review Requests', lever: 'leads', stage: 'enquiries', price: 100 },
          { id: 'speed', name: 'Speed to Lead', lever: 'conv', stage: 'reached', price: 9000 },
        ],
      }),
    });
    const { offers } = (await t.view(t.rep)).body;
    expect(offers.map((o: { offer: { id: string } }) => o.offer.id)).toEqual(['speed', 'reviews']);
    // Published for roofing: 56% get an answer, so 264 of 600 do not, and a fifth of them can be won back.
    expect(offers[0].value).toBeCloseTo(264 * 0.2 * (0.25 / 0.56) * 9000 * 0.3);
  });

  it('values a rebooking fix on the customers they already have', async () => {
    const t = await setup({ services: [{ id: 'sv4', name: 'Rebooking Reminders', lever: 'tx', stage: 'stay', price: 900 }] });
    const rebooking = async () => (await t.view(t.rep)).body.offers.find((o: { offer: { id: string } }) => o.offer.id === 'sv4');
    // Before they say how many customers they have: the playbook's repeat purchases, as for any other fix on that lever.
    expect((await rebooking()).value).toBeCloseTo(600 * 0.25 * 0.1 * 9000 * 0.3);
    expect((await t.view(t.rep)).body.base).toEqual([]);

    await t.post('call1', REP('How many are on a maintenance plan, and how many leave?', 1));
    await t.post('call1', PROSPECT('We have 400 on a plan, and we lose maybe 2% a month.', 6));
    await t.live().flush(t.org.id, 'call1', await t.ref());
    const { body } = await t.view(t.rep);
    const stay = 0.98 ** 12;
    expect(body.said.stay).toMatchObject({ quote: 'we lose maybe 2% a month' });
    expect(body.base).toEqual([
      { key: 'existing', value: 400, said: true },
      { key: 'stay', value: expect.closeTo(stay, 9), said: true },
    ]);
    expect(await rebooking()).toMatchObject({ fit: 'possible', value: expect.closeTo(((400 * (1 - stay) * 0.1) / 2) * 9000 * 0.3, 4) });
    expect(JSON.stringify(body)).not.toMatch(/losing/i);
  });

  it('keeps their room for more work in the industry\'s unit, and drops a number whose quote is not in the call', async () => {
    const t = await setup();
    const roof = { one: 'roof', many: 'roofs', per: 'week' };
    expect((await t.view(t.rep)).body.capacity).toEqual({ unit: roof, rows: [{ key: 'room', value: null }, { key: 'empty', value: null }, { key: 'worth', value: null }], sums: null });

    await t.post('call1', REP('How many roofs can your crews do in a week, and how many are booked?', 1));
    await t.post('call1', PROSPECT('We can do five roofs a week. Right now two of those are open.', 6));
    await t.live().flush(t.org.id, 'call1', await t.ref());
    const { body } = await t.view(t.rep);
    expect(body.capacity.rows).toEqual([{ key: 'room', value: 5 }, { key: 'empty', value: 2 }, { key: 'worth', value: null }]);
    expect(body.capacity.sums).toMatchObject({ taken: 3, share: 0.4, monthly: null });
    const saved = await t.live().state(t.org.id, 'call1', await t.ref());
    expect(saved.capacity).toMatchObject({ room: { quote: 'five roofs a week' }, empty: { quote: 'two of those are open' } });
    expect(promptFor(saved, saved.transcript.length)).toContain('Count room and empty in: roofs, for a week');
    // A calendar event has no researched industry.
    expect((await t.view(t.rep, 'cb1')).body.capacity).toBeNull();
  });

  it('follows ten calls a day to a sale, prices the gap, and drops a share nobody said', async () => {
    const t = await setup();
    await t.post('call1', REP('How many calls come in on a normal day, and what happens to them?', 1));
    await t.post('call1', PROSPECT("Ten calls a day, six days a week, we get to maybe 30%, close about one in five, a floor is about twenty grand. Nobody answers after five, but it all goes in the CRM.", 6));
    await t.live().flush(t.org.id, 'call1', await t.ref());
    const { body } = await t.view(t.rep);
    expect(body.funnel.rows).toEqual([
      { key: 'enquiries', value: 10, per: 'day' },
      { key: 'workdays', value: 6, per: null },
      { key: 'reached', value: 0.3, per: null },
      { key: 'booked', value: null, per: null },
      { key: 'showed', value: null, per: null },
      { key: 'closed', value: 0.2, per: null },
    ]);
    const same = funnel({ enquiries: { count: 10, per: 'day' }, workdaysPerWeek: 6, rates: { reached: 0.3, closed: 0.2 }, sale: 20_000 });
    expect(same.enquiries.month).toBeCloseTo(260);
    expect(body.funnel.gap.recovery.realistic.revenue).toEqual(same.stages[0]!.recovery.realistic.revenue);
    expect(body.funnel.gap.say.revenue.month).toBeCloseTo(same.stages[0]!.recovery.realistic.revenue.month / 2);
    // The five numbers follow from the same words.
    expect(body.board.map((b: { value: number; said: boolean }) => [Math.round(b.value * 100) / 100, b.said]).slice(0, 2)).toEqual([[3120, true], [0.06, true]]);
    expect(body.checks.map((c: { key: string; yes: boolean | null }) => [c.key, c.yes])).toEqual([['fast', false], ['qualifies', null], ['books', null], ['confirms', null], ['logs', true]]);

    await t.math(t.rep, true);
    const seen = (await t.screen()).body;
    expect(seen.funnel.map((f: { key: string }) => f.key)).toEqual(['enquiries', 'workdays', 'reached', 'closed']);
    expect(Object.keys(seen.said)).toEqual(['sale']);
    expect(JSON.stringify(seen)).not.toMatch(/recovery|revenue|restate|3120|eighty|CRM/);
    const s = await t.live().state(t.org.id, 'call1', await t.ref());
    expect(promptFor(s, s.transcript.length)).toContain('Still to ask, in order: booked, showed\n');
  });

  it('adds up the work done by hand, ranks the fix for it on that cost, and shows the prospect the sum without the price', async () => {
    const t = await setup({ services: [{ id: 'ad', name: 'Admin Automation', lever: 'margin', price: 4000 }] });
    await t.post('call1', REP('Who types the quotes up today?', 1));
    await t.post('call1', PROSPECT('Two people spend about ten hours a week each re-typing quotes, at about $30 an hour.', 6));
    await t.math(t.rep, true);
    await t.live().flush(t.org.id, 'call1', await t.ref());
    const { body } = await t.view(t.rep);
    // The model also reported tools nobody mentioned.
    expect(body.work.parts.map((p: { key: string; value: number }) => [p.key, p.value])).toEqual([['people', 2], ['hours', 10], ['hourly', 30]]);
    expect(body.work.total).toEqual({ hours: 20, cost: { week: 600, month: 2600, year: 31_200, threeYears: 93_600 } });
    expect(body.work.price).toBe(3120);
    expect(body.offers.find((o: { offer: { id: string } }) => o.offer.id === 'ad')).toMatchObject({ value: 31_200, fromWork: true, fit: 'possible', estimated: false, paybackDays: null });
    const seen = (await t.screen()).body;
    expect(seen.work.total.cost.year).toBe(31_200);
    expect(JSON.stringify(seen)).not.toMatch(/price|\b3120\b|Admin|tools/);
  });

  it('streams each change to the rep', async () => {
    const t = await setup();
    const abort = new AbortController();
    const res = await t.server.handlers.call(
      new Request(`${PUBLIC_URL}/orgs/${t.org.id}/calls/call1/live/stream`, { headers: { cookie: t.rep.cookie }, signal: abort.signal }),
      t.org.id,
      'call1',
      'stream',
    );
    expect(res.headers.get('content-type')).toBe('text/event-stream');
    const reader = res.body!.getReader();
    const next = async () => JSON.parse(new TextDecoder().decode((await reader.read()).value).replace(/^data: /, '').trim());
    expect((await next()).transcript).toEqual([]);
    await t.post('call1', RECORDING[0]![0]);
    expect((await next()).transcript).toHaveLength(1);
    await t.post('call1', RECORDING[0]![1]);
    expect((await next()).transcript).toHaveLength(2);
    await t.live().flush(t.org.id, 'call1', await t.ref());
    expect((await next()).goal.amount).toBe(2_000_000);
    abort.abort();
  });

  it('counts talk time from speech events', async () => {
    const t = await setup();
    // A calendar bot: the rep is known by name, so their speech counts as the rep's.
    for (const e of [speech(1, 'Sam Rivera', true, 0), speech(1, 'Sam Rivera', false, 10), speech(2, 'Dana Owner', true, 10), speech(2, 'Dana Owner', false, 40)]) {
      expect((await t.post('cb1', e)).status).toBe(200);
    }
    const { body } = await t.view(t.rep, 'cb1');
    expect(body.talkTime).toEqual({
      repPercent: 25,
      speakers: [
        { name: 'Dana Owner', seconds: 30, rep: false },
        { name: 'Sam Rivera', seconds: 10, rep: true },
      ],
    });
    expect(body.repName).toBe('Sam Rivera');
    // A calendar event has no research, so no money figures until all five numbers are said.
    expect(body.offers).toEqual([]);
  });

  it('keeps the lines flowing when the model fails, and says so', async () => {
    const t = await setup({
      extract: async () => {
        throw new Error('model down');
      },
    });
    await t.post('call1', RECORDING[0]![1]);
    await t.live().flush(t.org.id, 'call1', await t.ref());
    const { body } = await t.view(t.rep);
    expect(body.error).toBe(EXTRACTION_FAILED);
    expect(body.transcript).toHaveLength(1);
  });

  it('marks an answer the schema rejects as a missed update', async () => {
    const t = await setup();
    await t.post('call1', REP('This line makes the mock fail', 2));
    await t.live().flush(t.org.id, 'call1', await t.ref());
    expect((await t.view(t.rep)).body.error).toBe(EXTRACTION_FAILED);
  });
});

describe('prospect screen', () => {
  it('shows the report’s before and after only while the rep shows it, with nothing else', async () => {
    const t = await setup();
    const shown = { business: 'Ridge Roofing Co', service: 'Missed-Call Text Back', before: { quote: 'Leave a message', source: 'https://ridgeroofing.example/contact' }, after: { kind: 'words', does: 'Texts back.' } };
    const db = await t.server.control.openOrgDb(t.org.id);
    await db.execute({ sql: "UPDATE reports SET content = json_set(content, '$.better', json(?)) WHERE booking_id = 'bk1'", args: [JSON.stringify(shown)] });
    expect((await t.view(t.rep)).body).toMatchObject({ better: shown, showBetter: false });
    expect((await t.screen()).body.better).toBeNull();
    expect(await t.better(t.stranger, true)).toBe(404);
    expect(await t.better(t.rep, 'yes')).toBe(400);
    expect(await t.better(t.rep, true)).toBe(200);
    expect((await t.screen()).body).toEqual({ prospect: 'Dana Owner', showMath: false, said: {}, funnel: [], work: null, goal: null, gap: null, better: shown });
    expect(await t.better(t.rep, false)).toBe(200);
    expect((await t.screen()).body.better).toBeNull();
  });

  it('shows only what the prospect said, and only while the rep shows the math', async () => {
    const t = await setup();
    for (const part of RECORDING) {
      for (const event of part) await t.post('call1', event);
      await t.live().flush(t.org.id, 'call1', await t.ref());
    }
    const off = await t.screen();
    expect(off.status).toBe(200);
    expect(off.body).toEqual({ prospect: 'Dana Owner', showMath: false, said: {}, funnel: [], work: null, goal: null, gap: null, better: null });

    expect((await t.math(t.rep, true)).status).toBe(200);
    const on = (await t.screen()).body;
    expect(Object.keys(on).sort()).toEqual(['better', 'funnel', 'gap', 'goal', 'prospect', 'said', 'showMath', 'work']);
    expect(Object.keys(on.said).sort()).toEqual(['conv', 'margin', 'sale']);
    expect(on.funnel).toEqual([{ key: 'enquiries', value: 60, per: 'month', quote: 'around 60 calls a month' }]);
    // Nothing the prospect did not say: no estimates, offers, prices, coaching or transcript.
    const text = JSON.stringify(on);
    for (const word of ['offers', 'board', 'price', 'askNext', 'transcript', 'estimated', 'talkTime', 'Missed-Call', 'gain']) expect(text).not.toContain(word);
  });

  it('refuses a missing or wrong link token and another call’s token', async () => {
    const t = await setup();
    expect((await t.screen('')).status).toBe(401);
    expect((await t.screen('nope')).status).toBe(401);
    expect((await t.screen(screenToken(SECRET, t.org.id, 'cb1'))).status).toBe(401);
    expect((await t.screen(screenToken('another-secret-that-is-32-characters-long', t.org.id, 'call1'))).status).toBe(401);
    expect((await t.view(t.rep)).body.screenUrl).toBe(`${PUBLIC_URL}/screen/${t.org.id}/call1?token=${screenToken(SECRET, t.org.id, 'call1')}`);
  });
});

describe('access', () => {
  it('takes bot events only with the call’s own secret', async () => {
    const t = await setup();
    expect((await t.post('call1', RECORDING[0]![0], 'wrong')).status).toBe(401);
    expect((await t.post('call1', RECORDING[0]![0], CAL_HOOK)).status).toBe(401);
    expect((await t.post('missing', RECORDING[0]![0])).status).toBe(401);
    expect((await t.post('call1', 'not an event')).status).toBe(200);
    expect((await t.view(t.rep)).body.transcript).toEqual([]);
  });

  it('shows a calendar call only to its rep and the owner', async () => {
    const t = await setup();
    expect((await t.view(null)).status).toBe(401);
    expect((await t.view(t.stranger)).status).toBe(404);
    expect((await t.view(t.otherRep)).status).toBe(200);
    expect((await t.view(t.otherRep, 'cb1')).status).toBe(404);
    expect((await t.view(t.rep, 'cb1')).status).toBe(200);
    expect((await t.view(t.owner, 'cb1')).status).toBe(200);
    expect((await t.view(t.owner, 'nope')).status).toBe(404);
    expect((await t.math(t.otherRep, true, 'cb1')).status).toBe(404);
    expect((await t.math(t.rep, 'yes')).status).toBe(400);
  });
});
