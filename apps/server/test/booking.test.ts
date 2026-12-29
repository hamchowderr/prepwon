/**
 * The booking workflow end to end with no network: a stored booking
 * is researched (a recorded research result in
 * `test/fixtures/research/`), its likely problems come from AIMock
 * (`test/fixtures/aimock/report-problems.json`), the report is built and saved
 * in the org's database, and the bot is scheduled against a stubbed Recall API.
 */
import type { Crm } from '@prepwon/crm';
import { matchIndustry } from '@prepwon/domain';
import { RecallClient } from '@prepwon/meetings';
import { describe, expect, it, vi } from 'vitest';

import { createMastra } from '../src/app.ts';
import { insertBooking, type NewBooking } from '../src/bookings/insert.ts';
import { buildReport, type FindPlaybook, type Playbook, type Report } from '../src/report/build.ts';
import type { ReportResearch } from '../src/report/checklist.ts';
import { changesSince, keepsEarlier } from '../src/report/keep.ts';
import { FIELD_LABELS, REPORT_CHECKLIST } from '../src/report/plan.ts';
import { problemsPrompt, verifyProblems } from '../src/report/problems.ts';
import { runReportResearch } from '../src/report/research.ts';
import { botJoinAt } from '../src/bookings/bot.ts';
import { createBookingWorkflow, type Research, runBooking } from '../src/report/workflow.ts';
import { appNotifier, noticeStore } from '../src/notices/store.ts';
import { type UsageLimits, usageMeter } from '../src/usage/caps.ts';
import researchFixture from './fixtures/research/example-roofing.json';
import { PUBLIC_URL, signIn, testServer } from './helpers.ts';

const recorded = researchFixture as ReportResearch;

const PLAYBOOK: Playbook = {
  name: 'Residential Roofing',
  values: { leads: 1000, conv: 0.2, tx: 1, sale: 15000, margin: 0.3 },
  lifts: { leads: 0.1, conv: 0.25, tx: 0.05, sale: 0.05, margin: 0.05 },
};

const NOW = new Date('2026-12-16T12:00:00Z');

const booking = {
  prospectEmail: 'ada@gmail.com',
  prospectName: 'Ada Lee',
  website: 'https://www.example-roofing.com/',
  meetingUrl: 'https://meet.google.com/abc-defg-hij',
  startAt: '2026-12-18T15:00:00Z',
};

/** A Recall API that records every request and answers bot creation from the meetings package's recording. */
function stubRecall(status = 201) {
  const requests: { method: string; url: string; body: Record<string, unknown> }[] = [];
  const fetchStub: typeof fetch = async (input, init) => {
    requests.push({ method: init?.method ?? 'GET', url: String(input), body: init?.body ? JSON.parse(String(init.body)) : {} });
    const body = status < 300 ? { id: 'bot-123', join_at: '2026-12-18T14:58:00Z' } : { detail: 'nope' };
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  };
  return { requests, recall: new RecallClient({ apiKey: 'stub', fetch: fetchStub, sleep: async () => {} }) };
}

async function setup(options: { research?: Research; recall?: RecallClient | null; playbook?: Playbook | null; findPlaybook?: FindPlaybook; crm?: Crm | null; limits?: UsageLimits } = {}) {
  const pending: Promise<unknown>[] = [];
  const failures: string[] = [];
  const researched: string[] = [];
  let mastra: ReturnType<typeof createMastra>;
  const server = await testServer({
    onBooking: (orgId, bookingId) => run(orgId, bookingId),
    siteExists: async (host) => host !== 'ridgeroofng.test',
  });
  const run = (orgId: string, bookingId: string) => {
    const p = runBooking(mastra, server.control, orgId, bookingId).catch((e: unknown) => {
      failures.push(String(e));
    });
    pending.push(p);
    return p;
  };
  const usage = options.limits ? usageMeter({ control: server.control, defaults: options.limits, notify: appNotifier(server.control), now: () => NOW }) : undefined;
  mastra = createMastra(server.handlers, {
    bookingWorkflow: createBookingWorkflow({
      control: server.control,
      usage,
      recall: options.recall === undefined ? stubRecall().recall : options.recall,
      publicUrl: PUBLIC_URL,
      findPlaybook:
        options.findPlaybook ??
        (async (_org, industry) => ({
          playbook: industry === 'residential roofing' ? (options.playbook === undefined ? PLAYBOOK : options.playbook) : null,
          services: [],
        })),
      research:
        options.research ??
        (async (_m, input) => {
          researched.push(input.website);
          return recorded;
        }),
      crmFor: options.crm === undefined ? undefined : async () => options.crm ?? null,
      now: () => NOW,
    }),
  });
  const org = await server.control.createOrg({ name: 'Acme Sales', website: 'https://acme.test' });
  const db = await server.control.openOrgDb(org.id);
  let made = 0;
  const post = async (body: NewBooking = booking) => {
    const id = (await insertBooking(db, body, `calendar:ev-${++made}`, () => NOW))!;
    await run(org.id, id);
    return id;
  };
  const report = async (bookingId: string) => {
    const { rows } = await db.execute({ sql: 'SELECT status, content FROM reports WHERE booking_id = ?', args: [bookingId] });
    return { status: String(rows[0]!.status), content: JSON.parse(String(rows[0]!.content)) as Report };
  };
  const calls = async () => (await db.execute('SELECT booking_id, status, bot_id, join_at, hook_secret, note FROM calls')).rows;
  return { ...server, org, mastra, post, report, calls, researched, failures, pending, db, usage };
}

/** A CRM that records what Prepwon writes. */
function recordingCrm(fail = false) {
  const log: { op: string; args: unknown[] }[] = [];
  const crm: Crm = {
    name: 'test',
    findContact: async () => null,
    ensureContact: async (...args) => {
      log.push({ op: 'ensureContact', args });
      return 'contact-1';
    },
    writeOwnFields: async (...args) => {
      log.push({ op: 'writeOwnFields', args });
    },
    addNote: async (...args) => {
      if (fail) throw new Error('CRM down');
      log.push({ op: 'addNote', args });
      return `note-${log.filter((l) => l.op === 'addNote').length}`;
    },
    removeNote: async (...args) => {
      log.push({ op: 'removeNote', args });
    },
  };
  return { crm, log };
}

describe('report to the CRM', () => {
  it("adds the report to the org's CRM once: the contact, Prepwon's own fields and a note", async () => {
    const { crm, log } = recordingCrm();
    const t = await setup({ crm });
    const bookingId = await t.post();
    expect(log.map((l) => l.op)).toEqual(['ensureContact', 'writeOwnFields', 'addNote']);
    expect(log[0]!.args).toEqual(['ada@gmail.com', 'Ada Lee', 'Example Roofing']);
    expect(log[1]!.args).toEqual(['contact-1', { prepwon_report_status: 'Ready', prepwon_focus: 'Getting Back To Enquiries', prepwon_likely_problems: expect.stringContaining('may') }]);
    const note = log[2]!.args[1] as { title: string; html: string; kind: string };
    expect(note).toMatchObject({ title: 'Prepwon Report', kind: 'note' });
    expect(note.html).toContain('Likely problems to confirm');
    expect(note.html).toContain('About how many enquiries do you get in a month?');
    expect(note.html).not.toMatch(/losing|\bbrief\b/i);
    const { rows } = await t.db.execute({ sql: 'SELECT status, contact_id FROM crm_syncs WHERE booking_id = ?', args: [bookingId] });
    expect(rows[0]).toMatchObject({ status: 'done', contact_id: 'contact-1' });

    // Running the booking again writes nothing new.
    const again = await runBooking(t.mastra, t.control, t.org.id, bookingId);
    expect(again.crmStatus).toBe('done');
    expect(log).toHaveLength(3);
  });

  it('opens the note for a second call with the last one, and asks for no number they gave', async () => {
    const { crm, log } = recordingCrm();
    const t = await setup({ crm });
    await t.db.execute("INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at) VALUES ('first', 'x', '{}', 'ada@gmail.com', '2026-12-10T15:00:00Z')");
    await t.db.execute({ sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, notes, created_at, updated_at) VALUES ('n1', 'booking', 'first', 'b', 'ready', ?, 'x', 'x')", args: [JSON.stringify({ agreed: ['Ada sends her <price> list'], openQuestions: ['Who signs?'] })] });
    await t.db.execute("INSERT INTO calls (id, booking_id, status, created_at) VALUES ('c1', 'first', 'scheduled', 'x')");
    await t.db.execute({ sql: "INSERT INTO live_calls (id, source, state, created_at, updated_at) VALUES ('c1', 'booking', ?, 'x', 'x')", args: [JSON.stringify({ said: { leads: { value: 720, quote: '60 a month', at: 4 } } })] });
    await t.post();
    const { html } = log.find((l) => l.op === 'addNote')!.args[1] as { html: string };
    expect(html).toContain('Agreed: Ada sends her &lt;price&gt; list');
    expect(html).toContain('Still open: Who signs?');
    expect(html).toContain('Leads: 720');
    expect(html).not.toContain('About how many enquiries do you get in a month?');
  });

  it('keeps the report and the bot when the CRM fails, and says so', async () => {
    const t = await setup({ crm: recordingCrm(true).crm });
    const bookingId = await t.post();
    expect((await t.report(bookingId)).status).toBe('ready');
    expect((await t.calls())[0]).toMatchObject({ status: 'scheduled' });
    const { rows } = await t.db.execute({ sql: 'SELECT status, note FROM crm_syncs WHERE booking_id = ?', args: [bookingId] });
    expect(rows[0]).toMatchObject({ status: 'failed', note: 'The report could not be added to the CRM.' });
  });

  it('skips the CRM when none is connected', async () => {
    const t = await setup({ crm: null });
    const bookingId = await t.post();
    expect((await runBooking(t.mastra, t.control, t.org.id, bookingId)).crmStatus).toBe('none');
    expect((await t.db.execute('SELECT * FROM crm_syncs')).rows).toEqual([]);
  });
});

describe('booking workflow', () => {
  it("shares the bot the rep's calendar already gave the same meeting", async () => {
    const { requests, recall } = stubRecall();
    const t = await setup({ recall });
    await t.db.execute({
      sql: `INSERT INTO calendar_bots (id, event_id, calendar_id, status, bot_id, meeting_url, starts_at, created_at, updated_at)
            VALUES ('cb1', 'ev1', 'cal1', 'scheduled', 'cal-bot-9', 'https://meet.google.com/abc-defg-hij?authuser=0', '2026-12-18T15:00:30Z', 'x', 'x')`,
    });
    await t.post();
    expect(requests).toHaveLength(0);
    expect((await t.calls())[0]).toMatchObject({ status: 'scheduled', bot_id: 'cal-bot-9', note: "The rep's calendar already gave this meeting a bot." });
  });

  it('turns a booking into a saved report and one scheduled bot', async () => {
    const { requests, recall } = stubRecall();
    const t = await setup({ recall });
    const bookingId = await t.post();

    // Research starts from the website the booking gave, whatever the email address.
    expect(t.researched).toEqual(['https://www.example-roofing.com/']);

    const { status, content } = await t.report(bookingId);
    expect(status).toBe('ready');
    expect(content.company).toEqual({ name: 'Example Roofing', domain: 'example-roofing.com', description: expect.stringContaining('roofs') });
    expect(content.industry).toBe('residential roofing');
    expect(content.facts.map((f) => f.label)).toEqual(['What They Do', 'Industry', 'Services', 'Location', 'How Customers Buy', 'What Reviews Say']);
    expect(content.notFound).toEqual([
      'Customers',
      'Years In Business',
      'Booking And Contact Links',
      'Mobile Site Speed',
      'Search Rankings By Service',
      'Map Pack Position By Service',
      'Rating And Reviews',
      'Owner Replies To Reviews',
      'Tools They Use',
      'Google Ads',
      'Clear Next Step',
      'Prices And Payment',
      'Services Not Promoted',
      'Reviews On The Website',
      'Lead Tracking',
      'Reply Speed',
      'Profile Upkeep',
      'Hiring',
    ]);
    expect(content.openQuestions![0]).toEqual({
      field: 'target_customers',
      label: 'Customers',
      question: 'Do you work with businesses too, or only homeowners?',
      checked: 'The home and contact pages',
    });
    // An item the research left out gets the checklist's own question.
    expect(content.openQuestions!.find((q) => q.field === 'rating')).toMatchObject({ field: 'rating', question: 'How do you get reviews from happy customers today?', checked: null });
    // Two of the model's four problems survive the checks: one claims a loss, one cites the wrong page.
    expect(content.problems.map((p) => [p.lever, p.basis, p.source])).toEqual([
      ['conv', 'business', 'https://www.example-roofing.com/contact'],
      ['conv', 'industry', 'https://trade.example.org/roofing-survey'],
    ]);
    // The slow call back is a usual roofing problem, so its own usual question is not asked again; an id the library lacks is dropped.
    expect(content.problems.map((p) => p.usual)).toEqual(['missed-calls', undefined]);
    // The mix, then crews, then what the research found, then one usual problem nobody has seen here: asked, never listed as found.
    expect(content.questions!.map((q) => q.from)).toEqual(['mix', 'limit', 'research', 'research', 'usual']);
    expect(content.questions!.slice(2, 4).map((q) => q.ask)).toEqual(content.problems.map((p) => p.ask));
    expect(content.problems.map((p) => p.problem)).not.toContain(content.questions![4]!.why);
    expect(content.talk!.words.length).toBeGreaterThanOrEqual(5);
    expect(content.focus).toEqual({ lever: 'conv', stage: 'reached', name: 'Getting Back To Enquiries', from: 'problems', playbook: 'Residential Roofing' });
    expect(content.worksheet!.rows.map((n) => n.key)).toEqual(['leads', 'reached', 'booked', 'showed', 'closed', 'sale', 'tx', 'stay', 'existing', 'margin']);
    // Its own numbers: 20% of enquiries buy at $15,000.
    expect(content.worksheet).toMatchObject({ enquiryValue: { low: 3000, high: 3000, basis: 'playbook' }, customerValue: { low: 15000, basis: 'playbook', firstYear: true } });
    expect(content).not.toHaveProperty('numbersToAsk');
    expect(JSON.stringify(content)).not.toContain('"gain"');
    expect(JSON.stringify(content)).not.toMatch(/losing|\bbrief\b/i);

    const rows = await t.calls();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ booking_id: bookingId, status: 'scheduled', bot_id: 'bot-123', join_at: '2026-12-18T14:58:00.000Z' });
    expect(String(rows[0]!.hook_secret)).toMatch(/^[0-9a-f]{64}$/);

    expect(requests).toHaveLength(1);
    const sent = requests[0]!;
    expect(sent.method).toBe('POST');
    expect(sent.url).toBe('https://us-west-2.recall.ai/api/v1/bot/');
    expect(sent.body).toMatchObject({ meeting_url: booking.meetingUrl, bot_name: 'Acme Sales Notetaker', join_at: '2026-12-18T14:58:00.000Z' });
    // The webhook URL carries the secret; only its hash is stored.
    const hook = JSON.stringify(sent.body).match(/"url":"(http:\/\/localhost:4111\/orgs\/[^"]+\/transcript\?token=[^"]+)"/)?.[1];
    expect(hook).toBeDefined();
    expect(String(rows[0]!.hook_secret)).not.toBe(new URL(hook!).searchParams.get('token'));
  });

  it('picks the kind of business from the site text, and saves it or the question about the mix', async () => {
    const kinds: unknown[] = [];
    const t = await setup({
      research: async () => ({ ...recorded, siteText: 'Office cleaning' }),
      findPlaybook: async (_org, _industry, kind) => {
        kinds.push(kind);
        return { playbook: { ...PLAYBOOK, variant: 'Commercial Cleaning', values: { ...PLAYBOOK.values, margin: null } }, services: [] };
      },
    });
    const { content } = await t.report(await t.post());
    expect(kinds).toEqual([{ siteText: 'Office cleaning' }]);
    expect(content).toMatchObject({ variant: 'Commercial Cleaning', askFirst: null, focus: { lever: 'conv', stage: 'reached' } });
    expect(content.worksheet!.rows.find((n) => n.key === 'margin')!.usual).toBeNull();
  });

  it('saves an incomplete report with a note when research fails, and still schedules the bot', async () => {
    const t = await setup({
      research: async () => {
        throw new Error('Firecrawl is down');
      },
    });
    const bookingId = await t.post();
    const { status, content } = await t.report(bookingId);
    expect(status).toBe('incomplete');
    expect(content.facts).toEqual([]);
    expect(content.problems).toEqual([]);
    expect(content.notes).toEqual(['The research did not finish, so this report has no findings yet.']);
    expect((await t.calls())[0]).toMatchObject({ status: 'scheduled' });
  });

  it('pauses research and the bot at the monthly caps, says why on the report and the call, and tells the company once', async () => {
    const { requests, recall } = stubRecall();
    const t = await setup({ recall, limits: { bot_minutes: 0, research_runs: 1, model_tokens: null, practice_minutes: null } });
    const first = await t.post();
    // Under the research cap: researched and counted. At the bot cap: no bot, and the call says why.
    expect(t.researched).toHaveLength(1);
    expect((await t.usage!.used(t.org.id)).research_runs).toBe(1);
    const botCap = 'Your company used its 0 notetaker minutes for this month, so new meetings get no notetaker until January 1.';
    expect((await t.calls())[0]).toMatchObject({ booking_id: first, status: 'no_bot', bot_id: null, note: botCap });
    expect(requests).toHaveLength(0);

    const second = await t.post({ ...booking, prospectEmail: 'second@gmail.com', startAt: '2026-12-21T17:00:00Z' });
    expect(t.researched).toHaveLength(1);
    const researchCap = 'Your company used its 1 reports for this month, so new bookings get no research until January 1.';
    const { status, content } = await t.report(second);
    expect(status).toBe('incomplete');
    expect(content.notes).toContain(researchCap);
    expect(t.failures).toEqual([]);

    const told = (await noticeStore(t.control).list(t.org.id, 'anyone')).filter((n) => n.kind === 'usage_cap').map((n) => n.text);
    expect(told.sort()).toEqual([botCap, researchCap].sort());
  });

  it('records no bot when Recall is not set up or the link is not a meeting', async () => {
    const t = await setup({ recall: null });
    await t.post();
    expect((await t.calls())[0]).toMatchObject({ status: 'no_bot', bot_id: null, note: 'Meeting bots are not set up on this server.' });

    const u = await setup();
    await u.post({ ...booking, meetingUrl: 'https://example.com/room' });
    expect((await u.calls())[0]).toMatchObject({ status: 'no_bot', note: 'The meeting link is not a Zoom, Google Meet or Teams link.' });
  });

  it('books a phone call with no meeting link: a report, and no bot', async () => {
    const { recall, requests } = stubRecall();
    const t = await setup({ recall });
    const phone = { ...booking, meetingUrl: '' };
    const bookingId = await t.post(phone);
    expect((await t.report(bookingId)).status).toBe('ready');
    expect((await t.calls())[0]).toMatchObject({ status: 'no_bot', note: 'This call has no meeting link (a phone or in-person call), so no bot joins.' });
    expect(requests).toHaveLength(0);
  });

  it('marks the call failed when Recall refuses the bot', async () => {
    const t = await setup({ recall: stubRecall(400).recall });
    await t.post();
    expect((await t.calls())[0]).toMatchObject({ status: 'failed', bot_id: null });
  });

  it('never schedules a second bot for the same booking', async () => {
    const { requests, recall } = stubRecall();
    const t = await setup({ recall });
    const bookingId = await t.post();
    const run = await t.mastra.getWorkflow('booking').createRun();
    const again = await run.start({ inputData: { orgId: t.org.id, bookingId } });
    expect(again.status).toBe('success');
    expect(requests).toHaveLength(1);
    expect(await t.calls()).toHaveLength(1);
  });

  it('books one bot when two runs of the same booking overlap', async () => {
    const { requests, recall } = stubRecall();
    const t = await setup({ recall });
    const bookingId = await t.post();
    await t.db.execute('DELETE FROM calls');
    const start = async () => (await t.mastra.getWorkflow('booking').createRun()).start({ inputData: { orgId: t.org.id, bookingId } });
    const [a, b] = await Promise.all([start(), start()]);
    expect([a.status, b.status]).toEqual(['success', 'success']);
    // One bot from the first post, then exactly one for the overlapping pair.
    expect(requests).toHaveLength(2);
    expect(await t.calls()).toHaveLength(1);
  });

  it('never retries a call a crash left pending, because its bot may exist', async () => {
    const { requests, recall } = stubRecall();
    const t = await setup({ recall });
    const bookingId = await t.post();
    await t.db.execute({ sql: "UPDATE calls SET status = 'pending', bot_id = NULL WHERE booking_id = ?", args: [bookingId] });
    const again = await (await t.mastra.getWorkflow('booking').createRun()).start({ inputData: { orgId: t.org.id, bookingId } });
    expect(again.status === 'success' && again.result.callStatus).toBe('pending');
    expect(requests).toHaveLength(1);
  });

  it('marks the report incomplete and reports the failure when a run fails', async () => {
    const t = await setup({
      findPlaybook: async () => {
        throw new Error('playbooks unavailable');
      },
    });
    const bookingId = await t.post();
    expect(t.failures).toEqual([expect.stringContaining('Booking workflow failed')]);
    const { status, content } = await t.report(bookingId);
    expect(status).toBe('incomplete');
    expect(content.notes).toEqual(['The report could not be finished. Try running it again.']);
    // A whole report, so the app can draw it.
    expect(content).toMatchObject({ prospect: { name: 'Ada Lee' }, facts: [], problems: [] });
  });

  it('skips research for a booking with no website and asks for it on the call', async () => {
    const t = await setup();
    const bookingId = await insertBooking(t.db, { ...booking, website: '' }, 'calendar:ev-personal', () => NOW);
    await runBooking(t.mastra, t.control, t.org.id, bookingId!);
    expect(t.researched).toEqual([]);
    const { content } = await t.report(bookingId!);
    expect(content.notes).toEqual(['No business website yet: the guest booked with a personal email, so ask for it on the call.']);
    expect(content.openQuestions![0]).toEqual({ field: 'website', label: 'Website', question: 'What is the address of your business website?', checked: null });
  });

  it('sends no bot for a booking cancelled before its bot was scheduled', async () => {
    const { requests, recall } = stubRecall();
    const t = await setup({ recall });
    const bookingId = await insertBooking(t.db, booking, 'tool:cancelled-early', () => NOW);
    await t.db.execute({ sql: 'UPDATE bookings SET cancelled_at = ? WHERE id = ?', args: [NOW.toISOString(), bookingId!] });
    await runBooking(t.mastra, t.control, t.org.id, bookingId!);
    expect(requests).toHaveLength(0);
    expect((await t.calls())[0]).toMatchObject({ status: 'no_bot', note: 'The meeting was cancelled.' });
  });

  it('sends the bot to the time and link the booking has when the bot step runs', async () => {
    const { requests, recall } = stubRecall();
    const t = await setup({ recall });
    const bookingId = await insertBooking(t.db, booking, 'tool:moved-early', () => NOW);
    await t.db.execute({ sql: 'UPDATE bookings SET starts_at = ?, meeting_url = ? WHERE id = ?', args: ['2026-12-19T17:00:00.000Z', 'https://meet.google.com/xyz-abcd-efg', bookingId!] });
    await runBooking(t.mastra, t.control, t.org.id, bookingId!);
    expect(requests[0]!.body).toMatchObject({ meeting_url: 'https://meet.google.com/xyz-abcd-efg', join_at: '2026-12-19T16:58:00.000Z' });
  });

  it('starts where the problems are without a playbook for the industry', async () => {
    const t = await setup({ playbook: null });
    const { content } = await t.report(await t.post());
    expect(content.focus).toMatchObject({ stage: 'reached', from: 'problems', playbook: null });
    expect(content.problems).toHaveLength(2);
  });
});

describe('insertBooking', () => {
  it('stores one booking per key, however many arrive at once', async () => {
    const t = await setup();
    const ids = await Promise.all([1, 2, 3].map(() => insertBooking(t.db, { ...booking, prospectEmail: 'Ada@Gmail.com', startAt: '2026-12-18T07:00:00-08:00' }, 'calendar:same', () => NOW)));
    expect(ids.filter(Boolean)).toHaveLength(1);
    const { rows } = await t.db.execute('SELECT prospect_email, prospect_website, meeting_url, starts_at FROM bookings');
    expect(rows.map((r) => ({ ...r }))).toEqual([
      { prospect_email: 'ada@gmail.com', prospect_website: booking.website, meeting_url: booking.meetingUrl, starts_at: '2026-12-18T15:00:00.000Z' },
    ]);
  });
});

describe('report pieces', () => {
  it('reuses research a restarted step already finished', async () => {
    const started: string[] = [];
    const fake = (earlier: unknown) =>
      ({
        getWorkflow: () => ({
          getWorkflowRunById: async () => earlier,
          createRun: async ({ runId }: { runId: string }) => {
            started.push(runId);
            return { start: async () => ({ status: 'success', result: recorded }) };
          },
        }),
      }) as never;
    const input = { website: 'https://b.co' };
    expect(await runReportResearch(fake({ status: 'success', result: { reused: true } }), input, 'r1-research')).toEqual({ reused: true });
    expect(started).toEqual([]);
    expect(await runReportResearch(fake({ status: 'failed' }), input, 'r1-research')).toBe(recorded);
    expect(started).toEqual(['r1-research']);
  });

  it('joins two minutes early, or now when the call is sooner', () => {
    expect(botJoinAt(new Date('2026-12-16T13:00:00Z'), NOW).toISOString()).toBe('2026-12-16T12:58:00.000Z');
    expect(botJoinAt(new Date('2026-12-16T12:01:00Z'), NOW)).toEqual(NOW);
  });

  it('drops problems whose quote is not at the cited page, reused, or carries a number the research lacks', () => {
    const quote = 'we will call you back within 2 business days';
    const kept = verifyProblems(
      {
        problems: [
          { lever: 'conv', stage: null, problem: 'Replies may take 2 days.', quote: `“${quote}”`, source: 'https://www.example-roofing.com/contact', ask: 'What happens next?', usual: null },
          { lever: 'leads', stage: null, problem: 'Replies may be slow.', quote, source: 'https://www.example-roofing.com/contact', ask: 'Who replies?', usual: null },
          { lever: 'sale', stage: null, problem: 'Prices may be 30% low.', quote: 'Roof replacement, roof repair and gutter installation', source: 'https://www.example-roofing.com/', ask: 'How do you price?', usual: null },
          { lever: 'tx', stage: null, problem: 'Too short.', quote: 'Roof replacement', source: 'https://www.example-roofing.com/', ask: 'Why?', usual: null },
          { lever: 'leads', stage: null, problem: 'They may be losing 40 leads.', quote: 'Great roof but it took a week', source: 'https://reviews.example.org/example-roofing', ask: 'How many?', usual: null },
          { lever: 'tx', stage: null, problem: 'Repeat work may be low.', quote: 'Fill in the form for a free estimate', source: 'https://www.example-roofing.com/contact', ask: 'Do 2 in 10 customers come back?', usual: null },
          { lever: 'leads', stage: null, problem: 'Since 2009 they may rely on referrals.', quote: 'for Springfield homeowners since 2009', source: 'https://www.example-roofing.com/', ask: 'Where do new customers come from?', usual: null },
        ],
      },
      recorded.enrichments,
    );
    // Kept: the first (its number is in its quote) and the last. Dropped: a reused quote, the wrong page,
    // a quote under three words, a loss claim, and a number in the question that its quote lacks.
    expect(kept.map((p) => p.problem)).toEqual(['Replies may take 2 days.', 'Since 2009 they may rely on referrals.']);
    // The first finding and a service that answers it make the example to show on the call.
    const service = { id: 's1', name: 'Speed to Lead', lever: 'conv' as const, price: 1500, templateId: 'speed-to-lead', does: 'Replies to every new enquiry.' };
    const report = buildReport({ prospect: { name: 'A', email: 'a@b.co', website: 'https://b.co' }, research: recorded, problems: kept, playbook: PLAYBOOK, services: [service], notes: [] });
    expect(report.better).toMatchObject({ service: 'Speed to Lead', before: { quote, source: 'https://www.example-roofing.com/contact' }, after: { kind: 'text' } });
    expect(JSON.stringify(report.better)).not.toContain('1500');
    expect(buildReport({ prospect: { name: 'A', email: 'a@b.co', website: 'https://b.co' }, research: recorded, problems: kept, playbook: PLAYBOOK, notes: [] }).better).toBeNull();
    expect(kept[0]).toEqual({ lever: 'conv', stage: null, problem: 'Replies may take 2 days.', quote, source: 'https://www.example-roofing.com/contact', ask: 'What happens next?', basis: 'business' });
  });

  it('gives the model the usual problems to look for, and never lists one the research does not back up', () => {
    const usual = matchIndustry('house cleaning')!.talk.problems;
    const prompt = problemsPrompt({ companyName: 'B', domain: 'b.co', description: '' }, {}, usual);
    expect(prompt).toContain('- cleaner-turnover: ');
    // Nothing outside shows an open quote, so the model is not asked to find one.
    expect(prompt).not.toContain('- open-quotes: ');

    const p = usual[0]!;
    const claimed = [{ lever: 'tx' as const, stage: null, problem: p.problem, quote: 'we are always hiring cleaners', source: 'https://b.co/', ask: p.ask, usual: p.id }];
    expect(verifyProblems({ problems: claimed }, recorded.enrichments, usual)).toEqual([]);

    const industry = matchIndustry('house cleaning');
    const report = buildReport({ prospect: { name: 'A', email: 'a@b.co', website: 'https://b.co' }, research: null, problems: [], playbook: null, industry, notes: [] });
    expect(report.problems).toEqual([]);
    expect(report.questions!.map((q) => q.from)).toEqual(['limit', 'usual', 'usual', 'usual', 'usual']);
    expect(report.pushbacks).toContainEqual({ kind: 'crm', why: 'What puts owners in this industry off: Being told to replace their scheduling software.' });
  });

  it('builds a report with no research as empty and incomplete in its parts', () => {
    const report = buildReport({ prospect: { name: 'A', email: 'a@b.co', website: 'https://b.co' }, research: null, problems: [], playbook: null, notes: ['x'] });
    expect(report).toMatchObject({ company: { name: null, domain: null, description: null }, industry: null, facts: [], notFound: [], focus: null, notes: ['x'] });
    expect(report).not.toHaveProperty('questions');
    // Every report asks who else has a say, whatever the research found.
    expect(report.pushbacks).toHaveLength(3);
    expect(report.whoElse?.ask).toBe('Besides you, who else has a say in a decision like this?');
    expect(report.tried?.ask).toBe('What have you tried for this, what worked and what didn’t?');
  });

  it('estimates past customers from the years in business and the playbook, and leaves the estimate out without either', () => {
    const since = 'In business 14 years, since 2012 (BBB)';
    const evidence = { value: [since], source_url: 'https://www.bbb.org/x', exact_text: since, confidence: 1 };
    const build = (years: number | null, playbook: Playbook | null) =>
      buildReport({
        prospect: { name: 'A', email: 'a@b.co', website: 'https://b.co' },
        research: {
          company: { companyName: 'B', domain: 'b.co', description: '', website: 'https://b.co', confidence: 1 },
          enrichments: { years_in_business: { field: 'years_in_business', value: [since], confidence: 1, source: evidence.source_url, corroboration: { evidence: [evidence], sources_agree: true } } },
          yearsInBusiness: years,
        },
        problems: [],
        playbook,
        notes: [],
      });
    const roofing: Playbook = { name: 'Roofing', values: { leads: 600, conv: 0.2, tx: 1, sale: 9000, margin: 0.3 } };
    const age = (r: Report) => r.facts.find((f) => f.field === 'years_in_business')!.value;

    // 14 years of 120 customers a year, and half that.
    expect(build(14, roofing).yearsInBusiness).toBe(14);
    expect(age(build(14, roofing))).toEqual([since, 'Estimate: about 840 to 1,700 past customers, from 14 years and up to 120 customers a year in your Roofing playbook']);
    expect(age(build(1, roofing))).toEqual([since, 'Estimate: about 60 to 120 past customers, from 1 year and up to 120 customers a year in your Roofing playbook']);
    expect(age(build(14, null))).toEqual([since]);
    expect(age(build(14, { ...roofing, values: { ...roofing.values, leads: null } }))).toEqual([since]);
    expect(age(build(null, roofing))).toEqual([since]);
  });

  it('has one checklist item per field, each with a Title Case label and a question for the call', () => {
    const names = REPORT_CHECKLIST.map((f) => f.name);
    expect(new Set(names).size).toBe(names.length);
    for (const f of REPORT_CHECKLIST) {
      for (const word of f.displayName.split(' ')) expect(word, f.displayName).toMatch(/^[A-Z][a-z]*$/);
      expect(f.ask, f.name).toMatch(/\?$/);
    }
  });
});

describe('running a report again', () => {
  const rerun = (t: Awaited<ReturnType<typeof setup>>, bookingId: string, cookie?: string) =>
    t.handlers.rerunReport(
      new Request(`${PUBLIC_URL}/orgs/${t.org.id}/bookings/${bookingId}/report`, { method: 'POST', headers: cookie ? { cookie } : {} }),
      t.org.id,
      bookingId,
    );

  it('lets a rep run a report with gaps again, with no second bot or CRM note', async () => {
    let fail = true;
    const { recall, requests } = stubRecall();
    const crm = recordingCrm();
    const t = await setup({
      recall,
      crm: crm.crm,
      research: async () => {
        if (fail) throw new Error('Firecrawl 429');
        return recorded;
      },
    });
    const bookingId = await t.post();
    expect((await t.report(bookingId)).status).toBe('incomplete');
    const bots = requests.length;
    const notes = crm.log.length;

    const rep = await signIn(t, 'sam@acme.test');
    await t.control.addMember(t.org.id, rep.userId, 'member');
    fail = false;
    const res = await rerun(t, bookingId, rep.cookie);
    expect(res.status).toBe(202);
    // A second press while it runs starts nothing.
    expect((await rerun(t, bookingId, rep.cookie)).status).toBe(409);
    await Promise.all(t.pending.splice(0));

    expect((await t.report(bookingId)).status).toBe('ready');
    expect(requests).toHaveLength(bots);
    expect(crm.log).toHaveLength(notes);
    expect(t.failures).toEqual([]);
  });

  it('keeps the earlier report when the new run finds nothing, and says why', async () => {
    const good = recorded;
    let next: () => ReportResearch = () => good;
    const t = await setup({ research: async () => next() });
    const bookingId = await t.post();
    const before = await t.report(bookingId);
    expect(before.status).toBe('ready');
    expect(before.content.problems.length).toBeGreaterThan(0);
    const rep = await signIn(t, 'sam@acme.test');
    await t.control.addMember(t.org.id, rep.userId, 'member');
    const again = async () => {
      expect((await rerun(t, bookingId, rep.cookie)).status).toBe(202);
      await Promise.all(t.pending.splice(0));
      return (await t.db.execute({ sql: 'SELECT run FROM reports WHERE booking_id = ?', args: [bookingId] })).rows[0]!.run;
    };

    next = () => {
      throw new Error('Firecrawl 429');
    };
    expect(await again()).toBe(JSON.stringify({ failed: 'The research did not finish.' }));
    expect(await t.report(bookingId)).toEqual(before);

    next = () => ({ ...good, enrichments: {} });
    expect(await again()).toBe(JSON.stringify({ failed: 'The research found nothing this time.' }));
    expect(await t.report(bookingId)).toEqual(before);

    // A run that works clears the reason and says nothing changed.
    next = () => good;
    expect(JSON.parse(String(await again()))).toEqual({ changes: { at: NOW.toISOString(), found: [], changed: [], gone: [] } });
    expect(await t.report(bookingId)).toEqual(before);
  });

  it('saves the step it is on, and what it found that the last run did not', async () => {
    const steps: unknown[] = [];
    let t!: Awaited<ReturnType<typeof setup>>;
    const run = async () => {
      const r = (await t.db.execute('SELECT run FROM reports')).rows[0]!.run;
      return r == null ? null : JSON.parse(String(r));
    };
    t = await setup({
      research: async (_m, _input, _id, onStep) => {
        for (const step of ['read', 'answer', 'rankings'] as const) {
          onStep!(step);
          await vi.waitFor(async () => expect((await run())?.step).toBe(step));
          steps.push(await run());
        }
        const { services: _services, ...rest } = recorded.enrichments;
        return steps.length > 3 ? recorded : { ...recorded, enrichments: rest };
      },
    });
    const bookingId = await t.post();
    expect(steps).toEqual([{ step: 'read' }, { step: 'answer' }, { step: 'rankings' }]);
    // The first run has nothing to compare with.
    expect(await run()).toBeNull();

    const rep = await signIn(t, 'sam@acme.test');
    await t.control.addMember(t.org.id, rep.userId, 'member');
    await rerun(t, bookingId, rep.cookie);
    await Promise.all(t.pending.splice(0));
    expect(steps.at(-1)).toEqual({ was: 'ready', step: 'rankings' });
    expect((await run()).changes).toMatchObject({ found: [FIELD_LABELS.services], changed: [], gone: [] });
  });

  it('counts only measured facts and the rating as changed', () => {
    const report = (rating: string, services: string, links: string) => ({
      ...buildReport({ prospect: { name: 'A', email: 'a@b.co', website: 'https://b.co' }, research: null, problems: [], playbook: null, notes: [] }),
      facts: Object.entries({ rating, services, site_links: links }).map(([field, value]) => ({ field, label: field, value, source: null, quote: null })),
    });
    const changed = (a: Report, b: Report) => changesSince(a, b, NOW)!.changed;
    expect(changed(report('4.3 from 87 reviews', 'Roofs', 'All work'), report('Rated 4.3 by 87 reviews', 'Roofing', 'All work'))).toEqual([]);
    expect(changed(report('4.3 from 87 reviews', 'Roofs', 'All work'), report('4.4 from 90 reviews', 'Roofs', '1 broken'))).toEqual(['rating', 'site_links']);
  });

  it('keeps every run that found something, and uses the newest', async () => {
    let next: () => ReportResearch = () => recorded;
    const t = await setup({ research: async () => next() });
    const bookingId = await t.post();
    const rep = await signIn(t, 'sam@acme.test');
    await t.control.addMember(t.org.id, rep.userId, 'member');
    const again = async () => {
      await rerun(t, bookingId, rep.cookie);
      await Promise.all(t.pending.splice(0));
    };
    const versions = async () => (await t.db.execute('SELECT id, status, content FROM report_versions ORDER BY rowid')).rows;
    const used = async () => (await t.db.execute('SELECT version_id FROM reports')).rows[0]!.version_id;
    expect(await used()).toBe((await versions())[0]!.id);

    const { services: _services, ...rest } = recorded.enrichments;
    next = () => ({ ...recorded, enrichments: rest });
    await again();
    const two = await versions();
    expect(two).toHaveLength(2);
    expect(await used()).toBe(two[1]!.id);
    expect(JSON.parse(String(two[1]!.content))).toEqual((await t.report(bookingId)).content);

    // A run that found nothing is not one to go back to.
    next = () => {
      throw new Error('down');
    };
    await again();
    expect(await versions()).toHaveLength(2);
    expect(await used()).toBe(two[1]!.id);
  });

  it('starts again a run a server restart cut off, once it has stood still', async () => {
    const t = await setup();
    const bookingId = await t.post();
    const rep = await signIn(t, 'sam@acme.test');
    await t.control.addMember(t.org.id, rep.userId, 'member');
    const cutOff = (minutes: number) =>
      t.db.execute({ sql: `UPDATE reports SET status = 'researching', run = '{"was":"ready","step":"read"}', updated_at = ?`, args: [new Date(Date.now() - minutes * 60_000).toISOString()] });
    await cutOff(5);
    expect((await rerun(t, bookingId, rep.cookie)).status).toBe(409);
    await cutOff(16);
    expect((await rerun(t, bookingId, rep.cookie)).status).toBe(202);
    await Promise.all(t.pending.splice(0));
    expect((await t.report(bookingId)).status).toBe('ready');
  });

  it('reads the pages again only when a report was made before', async () => {
    const fresh: unknown[] = [];
    const t = await setup({
      research: async (_m, input) => {
        fresh.push(input.fresh);
        return recorded;
      },
    });
    const bookingId = await t.post();
    const rep = await signIn(t, 'sam@acme.test');
    await t.control.addMember(t.org.id, rep.userId, 'member');
    await rerun(t, bookingId, rep.cookie);
    await Promise.all(t.pending.splice(0));
    expect(fresh).toEqual([false, true]);
  });

  it('keeps the earlier report when the month has no research left', async () => {
    const t = await setup({ limits: { bot_minutes: null, research_runs: 1, model_tokens: null, practice_minutes: null } });
    const bookingId = await t.post();
    const before = await t.report(bookingId);
    expect(before.status).toBe('ready');
    const rep = await signIn(t, 'sam@acme.test');
    await t.control.addMember(t.org.id, rep.userId, 'member');
    await rerun(t, bookingId, rep.cookie);
    await Promise.all(t.pending.splice(0));
    expect(await t.report(bookingId)).toEqual(before);
    const { run } = (await t.db.execute({ sql: 'SELECT run FROM reports WHERE booking_id = ?', args: [bookingId] })).rows[0]!;
    expect(JSON.parse(String(run)).failed).toMatch(/research/i);
  });

  it('brings the earlier report back when the run breaks', async () => {
    let breaks = false;
    const t = await setup({
      findPlaybook: async () => {
        if (breaks) throw new Error('library down');
        return { playbook: PLAYBOOK, services: [] };
      },
    });
    const bookingId = await t.post();
    const before = await t.report(bookingId);
    const rep = await signIn(t, 'sam@acme.test');
    await t.control.addMember(t.org.id, rep.userId, 'member');
    breaks = true;
    await rerun(t, bookingId, rep.cookie);
    await Promise.all(t.pending.splice(0));
    expect(t.failures).toHaveLength(1);
    expect(await t.report(bookingId)).toEqual(before);
  });

  it('never keeps findings from another website, or hides that the first run lost the problems', () => {
    const build = (website: string, research: ReportResearch | null) => buildReport({ prospect: { name: 'A', email: 'a@b.co', website }, research, problems: [], playbook: null, notes: [] });
    expect(keepsEarlier(build('https://b.co', recorded), build('https://b.co', null), false)).toBe(true);
    expect(keepsEarlier(build('https://b.co', recorded), build('https://c.co', null), false)).toBe(false);
    expect(keepsEarlier(null, build('https://b.co', null), false)).toBe(false);
    expect(keepsEarlier({ version: 1, notes: ['x'] } as unknown as Report, build('https://b.co', null), false)).toBe(false);
    // The earlier one had no problems either, so the new facts are the better report.
    expect(keepsEarlier(build('https://b.co', recorded), build('https://b.co', recorded), true)).toBe(false);
  });

  it('researches the website a rep types for a guest who gave none, and changes nothing for a bad one', async () => {
    const t = await setup();
    const db = await t.control.openOrgDb(t.org.id);
    const bookingId = await t.post();
    const rep = await signIn(t, 'sam@acme.test');
    await t.control.addMember(t.org.id, rep.userId, 'member');
    // As a calendar guest with a personal email comes in: no website, and a report with no research.
    await db.execute({ sql: "UPDATE bookings SET prospect_website = NULL, payload = json_set(payload, '$.website', '') WHERE id = ?", args: [bookingId] });
    await rerun(t, bookingId, rep.cookie);
    await Promise.all(t.pending.splice(0));
    expect((await t.report(bookingId)).status).toBe('incomplete');
    t.researched.length = 0;

    const give = (body: string) =>
      t.handlers.rerunReport(new Request(`${PUBLIC_URL}/orgs/${t.org.id}/bookings/${bookingId}/report`, { method: 'POST', headers: { cookie: rep.cookie }, body }), t.org.id, bookingId);
    const booked = async () => (await db.execute({ sql: "SELECT prospect_website, json_extract(payload, '$.website') AS website FROM bookings WHERE id = ?", args: [bookingId] })).rows[0]!;
    for (const [body, message] of [
      [JSON.stringify({ website: 'ada@gmail.com' }), "Type the business's own website, like ridgeroofing.com."],
      [JSON.stringify({ website: '' }), "Type the business's own website, like ridgeroofing.com."],
      [JSON.stringify({ website: 'ridgeroofng.test' }), 'There is no website at that address. Check the spelling.'],
      ['{"website":', 'Invalid body'],
      ['{"site":"x"}', 'Invalid body'],
    ]) {
      const res = await give(body!);
      expect(res.status, body).toBe(400);
      expect((await res.json()).message).toBe(message);
    }
    expect((await booked()).prospect_website).toBeNull();
    expect((await t.report(bookingId)).status).toBe('incomplete');
    expect(t.researched).toEqual([]);

    expect((await give(JSON.stringify({ website: 'www.ridgeroofing.test/' }))).status).toBe(202);
    await Promise.all(t.pending.splice(0));
    expect(await booked()).toMatchObject({ prospect_website: 'https://www.ridgeroofing.test', website: 'https://www.ridgeroofing.test' });
    expect(t.researched).toEqual(['https://www.ridgeroofing.test']);
    expect((await t.report(bookingId)).status).toBe('ready');
    expect(t.failures).toEqual([]);
  });

  it('answers 401 signed out and 404 to another org or an unknown booking', async () => {
    const t = await setup();
    const bookingId = await t.post();
    expect((await rerun(t, bookingId)).status).toBe(401);
    const stranger = await signIn(t, 'other@else.test');
    expect((await rerun(t, bookingId, stranger.cookie)).status).toBe(404);
    const rep = await signIn(t, 'sam@acme.test');
    await t.control.addMember(t.org.id, rep.userId, 'member');
    expect((await rerun(t, 'no-such-booking', rep.cookie)).status).toBe(404);
  });
});
