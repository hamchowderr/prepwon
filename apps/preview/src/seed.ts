import { randomUUID } from 'node:crypto';
import { betaStore, contactStore, orgLibrary, pastWorkStore, resultsStore } from '@prepwon/db';
import { type Closeness, type ContactCounts, type DealStage, industryOwner, monthlyOf, NO_AUDIT_INPUTS, type PracticeIndustry, type PracticeOwner, practiceReview, SERVICE_TEMPLATES, totalOf } from '@prepwon/domain';
import { auditPageNow } from '@prepwon/server/src/audit/handlers.ts';
import { auditFeeStore, auditStore } from '@prepwon/server/src/audit/store.ts';
import { companyStore } from '@prepwon/server/src/company/store.ts';
import { keepsStore } from '@prepwon/server/src/company/keeps.ts';
import { lookStore } from '@prepwon/server/src/company/look.ts';
import { followUpStore } from '@prepwon/server/src/followup/store.ts';
import { nextOffers } from '@prepwon/server/src/notices/next-offer.ts';
import { quietDeals } from '@prepwon/server/src/notices/quiet.ts';
import { noticeStore } from '@prepwon/server/src/notices/store.ts';
import { unpaidDeals } from '@prepwon/server/src/notices/unpaid.ts';
import { findInPractice } from '@prepwon/server/src/practice/review.ts';

import { practiceLines, type PreviewApi } from './api.ts';
import { type Business, BUSINESSES, emailOf, formOf, siteOf } from './businesses.ts';
import type { ExampleAccounts } from './composio.ts';
import { callScript } from './script.ts';
import { callReader, laterEmailWriter } from './writers.ts';

/** What a contact export of this business would count to. */
const exampleList = (b: Business): ContactCounts => ({
  people: 1_840,
  stages: { interested: 760, active: 410, past: 520, unsorted: 150 },
  services: b.services.slice(0, 3).map((name, i) => ({ name, interested: 340 - i * 110, active: 190 - i * 50, past: 240 - i * 70, unsorted: 40 - i * 10 })),
  oldLeads: 412, pastQuiet: 365, conflicts: 58, loneTags: 23, duplicates: 96, emailedNoSignup: 31,
});

/** Who the filled-in account signs in as. */
export const EXAMPLE_USER = { name: 'Alex Morgan', email: 'alex@northline.example' };
const TEAMMATE = { name: 'Sam Rivera', email: 'sam@northline.example' };
const COMPANY = { name: 'Northline Automation', website: 'https://northline.example' };

const SERVICES: [id: string, price: number | null, monthly: number | null][] = [
  ['speed-to-lead', 2500, 300],
  ['missed-call-text', 1200, 150],
  ['voice-agent', 4500, 600],
  ['online-booking', 1800, 100],
  ['quote-follow-up', 2200, 250],
  ['reactivation', 1500, null],
  ['rebooking', 1600, 200],
  ['review-requests', 900, 120],
  ['admin-automation', 3500, 250],
];
/** What some of them cost to run, billed by others. */
const RUNNING: Record<string, { runningNote: string; runningLimit: number }> = {
  'missed-call-text': { runningNote: 'Texts, billed to you by the phone company', runningLimit: 40 },
  'voice-agent': { runningNote: 'Call minutes, billed to you by the phone company', runningLimit: 150 },
};
/** The one service they offer as a trial first. */
const VOICE_TRIAL = { price: 500, days: 14, works: 'It answers nine calls in ten and books at least three visits', after: 'Keep it at the full price, or we switch it off' };
const PLAYBOOKS = ['roofing', 'dental', 'hvac', 'property', 'medspa', 'moving', 'law', 'gym', 'cleaning', 'plumbing', 'detailing', 'salon', 'contractor', 'clinic', 'restaurant', 'pest'];

const DAY = 86_400_000;
/** The business on the call that is happening now. */
const LIVE = BUSINESSES[6]!;

type Past = {
  business: Business;
  daysAgo: number;
  deal?: { stage: DealStage; reason?: string; next?: [step: string, inDays: number]; value?: number; monthly?: number };
  /** What happened to the page sent after the call. */
  page?: 'published' | 'opened' | 'accepted';
  /** Its page has a second way to start: the first service on its own, or all of them. */
  two?: true;
  /** The one service they accepted on the page, by its template. All of them when left out. */
  bought?: string;
  notes?: 'none' | 'failed' | 'typed' | 'missed';
  /** How many times more leads became customers a month after the work, which the owner agreed to share. */
  after?: number;
};

const PAST: Past[] = [
  { business: BUSINESSES[7]!, daysAgo: 1 },
  { business: BUSINESSES[8]!, daysAgo: 2, deal: { stage: 'open', next: ['Walk through the plan', 1], value: 3700, monthly: 450 }, page: 'opened', two: true },
  { business: BUSINESSES[9]!, daysAgo: 4, deal: { stage: 'open', next: ['Send two dates for the kickoff', 2], value: 6700, monthly: 750 }, page: 'published' },
  { business: BUSINESSES[10]!, daysAgo: 6, page: 'accepted' },
  { business: BUSINESSES[11]!, daysAgo: 9, deal: { stage: 'open', next: ['Call back after their slow week', -2], value: 1600, monthly: 200 }, notes: 'typed' },
  { business: BUSINESSES[12]!, daysAgo: 13, deal: { stage: 'won', reason: 'Wanted quotes followed up without the owner doing it', value: 5700, monthly: 500 }, page: 'opened' },
  { business: BUSINESSES[13]!, daysAgo: 20, deal: { stage: 'lost', reason: 'Went with a cousin who builds websites' }, notes: 'none' },
  { business: BUSINESSES[14]!, daysAgo: 27, deal: { stage: 'won', reason: 'The usual numbers matched theirs', value: 3400, monthly: 270 } },
  { business: BUSINESSES[15]!, daysAgo: 41, deal: { stage: 'not_fit', reason: 'Two people and a full calendar, with nothing to automate yet' }, notes: 'failed' },
  { business: BUSINESSES[3]!, daysAgo: 48, page: 'accepted', bought: 'admin-automation', after: 1.4 },
  // Two who did not come and booked again: one is recorded, the other is for the rep to confirm.
  { business: BUSINESSES[2]!, daysAgo: 16, deal: { stage: 'no_show' }, notes: 'none' },
  { business: BUSINESSES[4]!, daysAgo: 5, notes: 'missed' },
];

const PRACTICE: { industry: PracticeIndustry; hoursAgo: number; mate?: boolean; result?: 'failed' | 'short'; leaveOut?: number }[] = [
  { industry: 'roofing', hoursAgo: 3 },
  { industry: 'dental', hoursAgo: 26 },
  { industry: 'hvac', hoursAgo: 50, leaveOut: 2 },
  { industry: 'law', hoursAgo: 75, result: 'failed' },
  { industry: 'gym', hoursAgo: 99, leaveOut: 4 },
  { industry: 'moving', hoursAgo: 124, result: 'short' },
  { industry: 'medspa', hoursAgo: 150 },
  { industry: 'dental', hoursAgo: 30, mate: true, leaveOut: 4 },
  { industry: 'cleaning', hoursAgo: 54, mate: true },
  { industry: 'salon', hoursAgo: 80, mate: true, leaveOut: 2 },
];

/** People the example user knows, and how many days ago they wrote, followed up and heard back. */
const PEOPLE: { name: string; closeness?: Closeness; wrote?: number; followedUp?: number; replied?: number }[] = [
  { name: 'Nina Castillo', closeness: 'close', wrote: 12 },
  { name: 'Owen Pratt', closeness: 'know', wrote: 11 },
  { name: 'Grace Lindqvist', closeness: 'close', wrote: 9, replied: 8 },
  { name: 'Darnell Hughes', closeness: 'close', wrote: 9, replied: 9 },
  { name: 'Mei Tanaka', closeness: 'know', wrote: 14, followedUp: 3, replied: 2 },
  { name: 'Victor Almeida', closeness: 'know', wrote: 15, followedUp: 4 },
  { name: 'Hannah Boyle', closeness: 'know', wrote: 6 },
  { name: 'Terrence Cole', closeness: 'while', wrote: 5 },
  { name: 'Ruth Okafor', closeness: 'while', wrote: 0 },
  { name: 'Paul Sorensen', closeness: 'close', wrote: 0 },
  ...['Amara Osei', 'Ben Whitaker', 'Carla Mendes'].map((name) => ({ name, closeness: 'close' as const })),
  ...['Dev Patel', 'Elena Rossi', 'Frank Dubois', 'Imani Brooks', 'Jonas Weber'].map((name) => ({ name, closeness: 'know' as const })),
  ...['Kira Novak', 'Luis Herrera', 'Monica Hale', 'Nate Fielding'].map((name) => ({ name, closeness: 'while' as const })),
  ...['Adele Fontaine', 'Bruce Tillman', 'Chloe Zhang', 'Dominic Ferro', 'Esther Kamau', 'Felix Brandt', 'Gina Moretti', 'Harold Yates', 'Isabel Cruz', 'Jamal Carter', 'Kathleen Doyle'].map((name) => ({ name })),
];

/** `hour` o'clock Pacific standard time about `daysAgo` days back, never on a weekend. */
function pastWorkday(daysAgo: number, hour: number): number {
  const at = new Date(Date.now() - daysAgo * DAY);
  at.setUTCDate(at.getUTCDate() - ({ 6: 1, 0: 2 }[at.getUTCDay()] ?? 0));
  return Math.min(at.setUTCHours(hour + 8, 0, 0, 0), Date.now() - 3 * 3_600_000);
}

/** A fresh filled-in company for the example user, with every date counted from now. */
export async function fillExample(api: PreviewApi, accounts: ExampleAccounts): Promise<{ orgId: string }> {
  const { control } = api;
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
  const person = async ({ name, email }: typeof EXAMPLE_USER) => {
    const found = (await control.client.execute({ sql: 'SELECT id FROM auth_user WHERE email = ?', args: [email] })).rows[0];
    if (found) return String(found.id);
    const id = randomUUID();
    await control.client.execute({ sql: 'INSERT INTO auth_user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)', args: [id, name, email, ago(60 * DAY), ago(60 * DAY)] });
    return id;
  };
  const me = await person(EXAMPLE_USER);
  const mate = await person(TEAMMATE);
  const org = await control.createOrg(COMPANY);
  const orgId = org.id;
  const db = await control.openOrgDb(orgId);
  const run = (sql: string, args: (string | number | null)[]) => db.execute({ sql, args });

  const library = orgLibrary(db);
  for (const [templateId, price, monthly] of SERVICES) await library.addService({ templateId, price, monthly, ...RUNNING[templateId], ...(templateId === 'voice-agent' && { trial: VOICE_TRIAL }) });
  for (const templateId of PLAYBOOKS) await library.addPlaybook({ templateId });
  const company = companyStore(db);
  const services = await library.services();
  await company.saveDraft({
    website: COMPANY.website,
    summary: 'Builds automations for local service businesses: answering new enquiries, following up quotes and bringing past customers back.',
    audience: 'Home service, dental and property management companies with 5 to 50 people',
    services: services.map((s) => ({ name: s.name, does: s.does, lever: s.lever, source: COMPANY.website })),
    pages: [COMPANY.website],
  });
  await company.approve(me);
  await lookStore(db).save({ logo: null, brand: '#0b5563', hot: '#ffb84d', contactName: EXAMPLE_USER.name, contactEmail: EXAMPLE_USER.email });
  await auditFeeStore(db).save({ amount: 500, days: 30 });
  await keepsStore(db).save({
    accounts: 'Yours. The phone number, the software and the domain are bought in your name, and we are added as guests.',
    data: 'Every contact, message and booking comes out as a spreadsheet. Ask and you have it the same day.',
    cancel: 'Write to us 30 days ahead. What we built stays switched on until then, and there is no fee.',
    cover: 'A second builder knows your setup and answers the same number when one of us is away.',
  });
  await pastWorkStore(db).save([
    { playbook: 'cleaning', business: 'A cleaning company in Savannah', did: 'Every new enquiry gets a reply and a time to pick within two minutes.', result: '9 more homes booked in the first month', url: null },
  ]);
  accounts.add(`${orgId}:crm`, 'ac_hubspot');
  accounts.add(`${orgId}:payments`, 'ac_stripe');

  const book = async (b: Business, startsAt: string, bookedAt: string) => {
    const id = randomUUID();
    const meetingUrl = `https://meet.google.com/${b.id.replaceAll('-', '').slice(0, 10)}`;
    await run(
      'INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, meeting_url, starts_at, booking_key, form_answers) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, bookedAt, JSON.stringify({ prospectName: b.person, prospectEmail: emailOf(b), website: siteOf(b), meetingUrl, startAt: startsAt }), emailOf(b), siteOf(b), meetingUrl, startsAt, `example:${id}`, JSON.stringify(formOf(b))],
    );
    await api.pastBooking(orgId, id, siteOf(b));
    return id;
  };

  const pages = followUpStore(db, api.files, orgId);
  const audits = auditStore(db);
  for (const [i, p] of PAST.entries()) {
    const { business: b } = p;
    const start = pastWorkday(p.daysAgo, 9 + (i * 2) % 7);
    const startsAt = new Date(start).toISOString();
    const ended = new Date(start + 40 * 60_000).toISOString();
    const bookingId = await book(b, startsAt, new Date(start - 3 * DAY).toISOString());
    await run('UPDATE reports SET created_at = ? WHERE booking_id = ?', [new Date(start - 3 * DAY).toISOString(), bookingId]);
    // The past call's bot has been and gone.
    await run("UPDATE calls SET status = 'scheduled', bot_id = ?, join_at = ?, note = NULL WHERE booking_id = ?", [randomUUID(), startsAt, bookingId]);
    if (p.notes !== 'none') {
      const callId = String((await run('SELECT id FROM calls WHERE booking_id = ?', [bookingId])).rows[0]!.id);
      const unwritten = p.notes === 'failed' || p.notes === 'missed';
      const lines = callScript(b, EXAMPLE_USER.name);
      const typed = p.notes === 'typed' ? [b.goal, ...b.problems.map((x) => x.answer)].join(' ') : null;
      await run(
        `INSERT INTO call_notes (id, source, booking_id, user_id, bot_id, transcript_id, status, transcript, lines, typed, error, missed, created_at, updated_at)
         VALUES (?, 'booking', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          callId, bookingId, me, randomUUID(), p.notes ? null : randomUUID(), unwritten ? 'failed' : 'writing',
          p.notes ? null : lines.map((l) => `${l.speaker}: ${l.text}`).join('\n'), p.notes ? null : JSON.stringify(lines), typed,
          unwritten ? 'The transcript is empty: nobody spoke while the bot recorded.' : null, p.notes === 'missed' ? 1 : null, ended, ended,
        ],
      );
      if (!unwritten) await api.afterCall(orgId, callId);
      await run('UPDATE call_notes SET updated_at = ?, reviewed_at = CASE WHEN reviewed_at IS NULL THEN NULL ELSE ? END WHERE id = ?', [ended, ended, callId]);
      await run('UPDATE notices SET created_at = ? WHERE link = ?', [ended, `/app/report/${bookingId}`]);
    }
    if (p.page) {
      // The owner read their phone log out after the call.
      await audits.make(bookingId);
      const phone = { from: 'log', agreed: false, period: 'week', total: 64, missed: 9, slow: 6 } as const;
      await audits.saveInputs(bookingId, { ...NO_AUDIT_INPUTS, phone, rate: b.said.conv?.value ?? null, sale: b.said.sale?.value ?? null, contacts: exampleList(b) });
      await audits.publish(bookingId, await auditPageNow(control, db, orgId, bookingId, (await audits.read(bookingId))!));
      if (p.two) {
        const { page } = (await pages.read(bookingId))!;
        const { lines, total, monthly } = page;
        const first = lines.slice(0, 1);
        await pages.save(bookingId, { ...page, lines: first, total: totalOf(first), monthly: monthlyOf(first) ?? undefined, second: { names: ['Start Small', 'Full Plan'], lines, total, ...(monthly && { monthly }) } });
      }
      await pages.publish(bookingId);
      await pages.setPay(bookingId, { url: api.connectUrl('Stripe Checkout', '/'), source: 'rep', linkId: null, amount: null, monthly: null });
      if (p.page !== 'published') await pages.opened(bookingId);
      if (p.page === 'accepted') {
        const kept = SERVICE_TEMPLATES.find((t) => t.id === p.bought)?.name;
        await pages.accept(bookingId, b.person, { serviceIds: kept ? services.filter((s) => s.name === kept).map((s) => s.id) : undefined });
        // They accepted two days after the call.
        const at = new Date(start + 2 * DAY).toISOString();
        await run('UPDATE follow_ups SET published_at = ?, accepted_at = ? WHERE booking_id = ?', [ended, at, bookingId]);
        await run('UPDATE deals SET created_at = ?, updated_at = ? WHERE booking_id = ?', [at, at, bookingId]);
        if (p.after) await run('UPDATE follow_ups SET paid_at = ? WHERE booking_id = ?', [at, bookingId]);
      }
    }
    if (p.deal) {
      const { stage, reason, next, value, monthly } = p.deal;
      const report = JSON.parse(String((await run('SELECT content FROM reports WHERE booking_id = ?', [bookingId])).rows[0]?.content ?? '{}')) as { focus?: { playbook?: string; lever?: string } };
      const nextAt = next ? new Date(Date.now() + next[1] * DAY).toISOString().slice(0, 10) : null;
      await run(
        `INSERT INTO deals (booking_id, stage, reason, next_step, next_at, value, monthly, playbook, lever, updated_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [bookingId, stage, reason ?? null, next?.[0] ?? null, nextAt, value ?? null, monthly ?? null, report.focus?.playbook ?? null, report.focus?.lever ?? null, me, ended, ended],
      );
    }
    const before = b.said.conv?.value;
    if ((p.deal?.stage === 'won' || p.after) && before !== undefined) {
      const day = (at: string | number) => new Date(at).toISOString().slice(0, 10);
      const failed = await resultsStore(db, () => new Date(ended)).save(bookingId, {
        numbers: [{ key: 'conv', before, beforeAt: day(startsAt), after: p.after ? before * p.after : null, afterAt: p.after ? day(start + 35 * DAY) : null }],
        business: p.after ? b.company : '',
        did: p.after ? 'Every enquiry gets a reply and a time to visit within minutes.' : '',
        agreedOn: p.after ? day(start + 36 * DAY) : null,
      });
      if (failed) throw new Error(failed);
    }
  }

  // One deal's next step has passed, one client has not paid, and one is ready for more: the daily checks find them, as they do on the live app.
  const now = new Date();
  const later = { control, files: api.files, emailAgent: laterEmailWriter, secret: api.authSecret, appUrl: api.publicUrl };
  const today = new Date(now.getTime() - 8 * 3_600_000).toISOString().slice(0, 10);
  for (const due of (await Promise.all([quietDeals(later), unpaidDeals({ files: api.files, payLinks: null }), nextOffers(later)].map((check) => check({ db, orgId, now, today })))).flat()) {
    await due.prepare?.();
    await noticeStore(control).add(orgId, due);
  }

  for (const c of PRACTICE) {
    const owner: PracticeOwner = industryOwner(c.industry, 'busy');
    const all = practiceLines(owner);
    const lines = (c.leaveOut ? all.filter((_, i) => i < 4 || i >= 4 + c.leaveOut!) : all).map((l) => ({ ...l, speaker: l.rep ? 'You' : owner.name }));
    const said = c.result === 'short' ? lines.slice(0, 2) : lines;
    const at = ago(c.hoursAgo * 3_600_000);
    const review = c.result ? null : JSON.stringify(practiceReview(owner, said, await findInPractice(callReader, owner, said)));
    await run(
      `INSERT INTO practice_calls (id, booking_id, user_id, status, owner, transcript, seconds, end_reason, created_at, started_at, ended_at, review_status, review, reviewed_at)
       VALUES (?, NULL, ?, 'done', ?, ?, ?, 'user_left', ?, ?, ?, ?, ?, ?)`,
      [randomUUID(), c.mate ? mate : me, JSON.stringify(owner), JSON.stringify(said), said.at(-1)!.at + 6, at, at, at, c.result ?? 'ready', review, at],
    );
  }

  for (const { name, closeness, wrote, followedUp, replied } of PEOPLE) {
    const on = (days = 0) => contactStore(db, me, () => new Date(Date.now() - days * DAY));
    const email = `${name.toLowerCase().replace(' ', '.')}@contacts.example`;
    await on(20).add([{ name, emails: [email], phones: [], link: null }], closeness ?? null);
    if (wrote === undefined) continue;
    const { id } = (await on().list()).find((c) => c.email === email)!;
    await on(wrote).wrote(id, 'first');
    if (followedUp !== undefined) await on(followedUp).wrote(id, 'follow');
    if (replied !== undefined) await on(replied).replied(id);
  }
  await contactStore(db, me).saveAbout({
    what: 'automations that answer new inquiries right away and follow up on every quote',
    why: 'I kept seeing good local companies lose work because nobody had time to reply.',
    who: 'home service companies with 5 to 50 people',
  });

  // The example user owns only this company, so signing in always opens it.
  await control.client.execute({ sql: 'DELETE FROM org_members WHERE user_id IN (?, ?)', args: [me, mate] });
  await control.addMember(orgId, me, 'owner');
  await control.addMember(orgId, mate, 'member');

  // The calls coming up arrive the way they do on the live app: from a connected calendar.
  const signIn = await api.calendars.connect(orgId, me, 'google_calendar');
  const state = new URL(new URL(signIn).searchParams.get('back')!).searchParams.get('state')!;
  const { calendar } = (await api.calendars.callback(state, 'preview', me))!;
  await api.calendars.sync(orgId, calendar.id);
  api.meetings.callOff(calendar.id, emailOf(BUSINESSES[5]!));
  await api.calendars.sync(orgId, calendar.id);

  const month = new Date().toISOString().slice(0, 7);
  await control.client.execute({
    sql: `INSERT INTO org_usage (org_id, month, bot_minutes, research_runs, model_tokens, practice_minutes) VALUES (?, ?, 412, 17, 1310000, 64)
          ON CONFLICT (org_id, month) DO UPDATE SET bot_minutes = 412, research_runs = 17, model_tokens = 1310000, practice_minutes = 64`,
    args: [orgId, month],
  });
  await run("INSERT INTO notice_channels (user_id, platform, destination, label, created_at) VALUES (?, 'slack', 'example-slack', 'Northline Automation', ?)", [me, ago(30 * DAY)]);
  await noticeStore(control).add(orgId, { userId: me, kind: 'page_opened', text: `${BUSINESSES[8]!.company} opened their follow-up page.`, link: '/app/deals' });

  await startLive(api, orgId, () => book(LIVE, ago(3 * 60_000), ago(2 * DAY)));
  return { orgId };
}

const talking = new Map<string, ReturnType<typeof setInterval>>();

/** Starts the call that is happening now, speaking one line every few seconds; a call that finished starts over. */
export async function startLive(api: PreviewApi, orgId: string, book?: () => Promise<string>): Promise<void> {
  if (talking.has(orgId)) return;
  const db = await api.control.openOrgDb(orgId);
  const bookingId = book ? await book() : String((await db.execute({ sql: 'SELECT id FROM bookings WHERE prospect_email = ?', args: [emailOf(LIVE)] })).rows[0]!.id);
  const startsAt = new Date(Date.now() - 3 * 60_000).toISOString();
  await db.execute({ sql: 'UPDATE bookings SET starts_at = ? WHERE id = ?', args: [startsAt, bookingId] });
  await db.execute({ sql: "UPDATE calls SET status = 'scheduled', bot_id = 'live', join_at = ?, note = NULL WHERE booking_id = ?", args: [startsAt, bookingId] });
  const callId = String((await db.execute({ sql: 'SELECT id FROM calls WHERE booking_id = ?', args: [bookingId] })).rows[0]!.id);
  await db.execute({ sql: 'DELETE FROM live_calls WHERE id = ?', args: [callId] });
  const ref = (await api.live.find(orgId, callId))!;
  const lines = callScript(LIVE, EXAMPLE_USER.name);
  let next = 0;
  const say = async () => {
    const l = lines[next++];
    if (!l) {
      clearInterval(talking.get(orgId));
      talking.delete(orgId);
      return;
    }
    await api.live.line(orgId, callId, ref, { speakerId: l.rep ? 1 : 2, speaker: l.speaker, isHost: l.rep, text: l.text, at: l.at, email: null });
  };
  // Enough has been said already for the page to show something.
  while (next < 7) await say();
  const timer = setInterval(() => void say().catch(() => {}), 8_000);
  timer.unref();
  talking.set(orgId, timer);
}

/** People on the beta's waitlist, for the page only the operator sees. */
export async function fillWaitlist(api: PreviewApi): Promise<void> {
  const beta = betaStore(api.control.client);
  const people = [
    ['nora@fieldnote.example', 'fieldnote.example', 'automation-ai-agency', '6-20', 'gohighlevel'],
    ['theo@voicewell.example', 'voicewell.example', 'voice-ai-agency', '21+', 'hubspot'],
    ['ines@solobuilds.example', 'solobuilds.example', 'solo-builder', '1-5', 'none'],
    ['caleb@liftworks.example', 'liftworks.example', 'agency-sales-team', '21+', 'salesforce'],
    ['yuki@tidyflows.example', 'tidyflows.example', 'automation-ai-agency', '1-5', 'other'],
  ] as const;
  for (const [email, website, builds, calls, crm] of people) await beta.join(email, website, null, { builds, calls, crm });
  await beta.approve(people[0][0], EXAMPLE_USER.email);
}
