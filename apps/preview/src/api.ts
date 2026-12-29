import { createHash, randomUUID } from 'node:crypto';
import { serve } from '@hono/node-server';
import { Mastra } from '@mastra/core';
import { Agent } from '@mastra/core/agent';
import { InMemoryStore } from '@mastra/core/storage';
import type { Crm } from '@prepwon/crm';
import type { ControlDb } from '@prepwon/db';
import { LEVERS, type PracticeOwner } from '@prepwon/domain';
import type { RecallClient } from '@prepwon/meetings';
import { createAfterCallWorkflow, runAfterCall } from '@prepwon/server/src/aftercall/workflow.ts';
import { apiRoutes } from '@prepwon/server/src/app.ts';
import { bookingBot } from '@prepwon/server/src/bookings/bot.ts';
import { bookingChanges } from '@prepwon/server/src/bookings/changes.ts';
import { bookingRecordBy } from '@prepwon/server/src/bookings/record-by.ts';
import { CALENDAR_CALLBACK_PATH, CALENDAR_FINISH_PATH } from '@prepwon/server/src/calendar/oauth.ts';
import { type CalendarService, calendarService } from '@prepwon/server/src/calendar/service.ts';
import type { CompanyDraft } from '@prepwon/server/src/company/profile.ts';
import { pageFilesFromEnv } from '@prepwon/server/src/followup/store.ts';
import { libraryFinder } from '@prepwon/server/src/library.ts';
import { type LiveCalls, liveCalls } from '@prepwon/server/src/live/service.ts';
import { NOTICE_PLATFORMS, PLATFORM_NAMES, type NoticeChannels, type NoticePlatform } from '@prepwon/server/src/notices/channels.ts';
import { appNotifier } from '@prepwon/server/src/notices/store.ts';
import { createBookingWorkflow, runBooking } from '@prepwon/server/src/report/workflow.ts';
import { openServer } from '@prepwon/server/src/server.ts';
import { type UsageMeter, usageMeter } from '@prepwon/server/src/usage/caps.ts';
import { Hono } from 'hono';
import { AccessToken } from 'livekit-server-sdk';

import { businessByEmail, BUSINESSES } from './businesses.ts';
import { exampleCalendarAuth, exampleCalendars } from './calendar.ts';
import type { ExampleAccounts } from './composio.ts';
import { callScript, readLines } from './script.ts';
import { callReader, emailWriter, followUpWriter, notesWriter, problemsWriter, researchOf } from './writers.ts';

export interface PreviewConfig {
  /** Where the databases are kept. */
  dataDir: string;
  authSecret: string;
  /** The address people open. */
  publicUrl: string;
  /** How long the pretend research takes, so the page shows its waiting state. */
  researchMs?: number;
}

/** The API key and secret practice calls are signed with, inside this process only. */
const VOICE = { url: 'wss://voice.example', apiKey: 'preview', apiSecret: createHash('sha256').update(randomUUID()).digest('hex') };
/** The only token the browser tests' stand-in for the voice library accepts (apps/web/e2e/fake-voice.ts). */
const VOICE_TOKEN = 'practice-token';
/** How long after a practice call starts its words arrive. */
const PRACTICE_MS = 12_000;

const failed = (what: string) => (error: unknown) => console.error(`[PREVIEW] ${what}: ${error instanceof Error ? error.message : String(error)}`);

/** What the setup page would read from the new company's website. */
const exampleCompany = (website: string): CompanyDraft => ({
  website,
  name: 'My Agency',
  summary: 'Builds automations for local service businesses: answering new enquiries, following up quotes and bringing past customers back.',
  audience: 'Home service, dental and property management companies with 5 to 50 people',
  services: [
    { name: 'Speed to Lead', does: 'Replies to every new enquiry within minutes and books the next step.', lever: 'conv', source: website },
    { name: 'Missed-Call Text Back', does: 'Texts anyone whose call was missed, with a link to book.', lever: 'leads', source: website },
    { name: 'Quote Follow-Up', does: 'Follows up every open quote until it gets a yes or a no.', lever: 'conv', source: website },
    { name: 'Admin Automation', does: 'Removes typing the same data into several tools.', lever: 'margin', source: website },
  ],
  pages: [website],
});

/**
 * The real API server with every outside service swapped for a stand-in: its
 * own handlers, workflows and checks run, and nothing leaves this process.
 */
export async function openApi(config: PreviewConfig, accounts: ExampleAccounts) {
  const { publicUrl, dataDir } = config;
  const connectUrl = (tool: string, back: string) => `${publicUrl}/preview/connect?${new URLSearchParams({ tool, back })}`;
  const files = pageFilesFromEnv({}, `${dataDir}/orgs`);
  const recall = {
    createBot: async () => ({ id: randomUUID() }),
    deleteBot: async () => undefined,
  } as unknown as RecallClient;
  let db!: ControlDb;
  const meetings = exampleCalendars(async (userId) => String((await db.client.execute({ sql: 'SELECT email FROM auth_user WHERE id = ?', args: [userId] })).rows[0]?.email ?? 'you@agency.example'));
  let calendars!: CalendarService;
  let live!: LiveCalls;
  let usage!: UsageMeter;

  /** Websites whose next research answers at once: the example company's past calls. */
  const quick = new Set<string>();

  const crmFor = async (orgId: string): Promise<Crm | null> =>
    accounts.has(`${orgId}:crm`) ? { name: 'example', findContact: async () => null, ensureContact: async (email) => email, writeOwnFields: async () => {}, addNote: async () => null, removeNote: async () => {} } : null;
  const booking = (orgId: string, bookingId: string) => runBooking(mastra, db, orgId, bookingId);
  const notify = (control: ControlDb) => appNotifier(control);
  const afterCall = (orgId: string, callId: string) => runAfterCall(mastra, db, notify(db), orgId, callId);

  const { control, handlers } = await openServer(
    // Better Auth names its cookie by this address's scheme. The web app inside the preview
    // believes it runs on this machine over http, so the API must read the same cookie name.
    { controlUrl: `file:${dataDir}/control.db`, dataDir: `${dataDir}/orgs`, authSecret: config.authSecret, publicUrl: 'http://127.0.0.1', signUps: 'waitlist' },
    async () => {},
    {
      usage: (c) => (usage = usageMeter({ control: c, defaults: { bot_minutes: 1200, research_runs: 60, model_tokens: 4_000_000, practice_minutes: 300 }, notify: notify(c) })),
      notify,
      calendars: (c) =>
        (calendars = calendarService({
          control: c,
          recall: meetings,
          auth: exampleCalendarAuth(connectUrl, `${publicUrl}${CALENDAR_CALLBACK_PATH}`),
          publicUrl,
          notify: notify(c),
          bookings: {
            created: (orgId, id) => void booking(orgId, id).catch(failed(`report for ${id}`)),
            changed: (orgId, id, change) => void bookingChanges({ control: c, recall, publicUrl })(orgId, id, change).catch(failed(`${change} ${id}`)),
          },
        })),
      live: (c) =>
        (live = liveCalls({
          control: c,
          findPlaybook: libraryFinder((orgId) => c.openOrgDb(orgId)),
          extract: async (s, to) => readLines(BUSINESSES.find((b) => b.person === s.prospect) ?? BUSINESSES[0]!, s.transcript, s.extractedTo, to),
        })),
      onBooking: booking,
      addBot: (orgId, id) => bookingBot({ control: db, recall, publicUrl }).retry(orgId, id),
      recordBy: (orgId, id, by, cals) => bookingRecordBy({ control: db, recall, publicUrl, calendars: cals })(orgId, id, by),
      draftCompany: async (website) => {
        await new Promise((r) => setTimeout(r, config.researchMs ?? 0));
        return exampleCompany(website);
      },
      readLook: async () => ({ logo: null, brand: '#0b5563', hot: '#e4572e' }),
      siteExists: async () => true,
      appUrl: publicUrl,
      followUpFiles: files,
      followUpWriter,
      followUpEmailWriter: emailWriter,
      payLinks: async (orgId) =>
        accounts.has(`${orgId}:payments`) ? { create: async ({ bookingId }) => ({ id: `pay-${bookingId}`, url: connectUrl('Stripe Checkout', `${publicUrl}/`) }), deactivate: async () => {}, status: async () => 'unpaid' } : null,
      startAfterCall: afterCall,
      callReader,
      // Any file added is "heard" as the first example business's call.
      transcribe: async () => {
        const [first, ...rest] = callScript(BUSINESSES[0]!, 'Speaker 1');
        return { turns: [first!, ...rest].map((l) => ({ speaker: l.speaker === first!.speaker ? 'Speaker 1' : 'Speaker 2', text: l.text, at: l.at })), seconds: 1_800 };
      },
      practice: VOICE,
      practiceReader: callReader,
      noticeChannels: (c) => exampleChannels(c, connectUrl, publicUrl),
    },
  );
  db = control;

  // The booking workflow asks this agent by name.
  const reportProblems = Object.assign(new Agent({ id: 'report-problems', name: 'Report problems', instructions: 'Answers from the example businesses.', model: 'preview/none' }), { generate: problemsWriter.generate });
  const mastra = new Mastra({
    storage: new InMemoryStore(),
    logger: false,
    agents: { reportProblems },
    workflows: {
      booking: createBookingWorkflow({
        control,
        recall,
        publicUrl,
        crmFor,
        usage,
        findPlaybook: libraryFinder((orgId) => control.openOrgDb(orgId)),
        research: async (_mastra, { website }) => {
          if (!quick.delete(website)) await new Promise((r) => setTimeout(r, config.researchMs ?? 0));
          return researchOf(businessByEmail(`${new URL(website).hostname}`) ?? BUSINESSES.find((b) => website.includes(`${b.id}.example`)) ?? BUSINESSES[0]!);
        },
      }),
      afterCall: createAfterCallWorkflow({
        control,
        recall,
        notesWriter,
        callReader,
        notify: notify(control),
        followUpFiles: files,
        followUpWriter,
        followUpEmail: { emailAgent: emailWriter, secret: config.authSecret, appUrl: publicUrl },
        crmFor,
      }),
    },
  });

  /** Does the voice worker's part of a practice call: joins the room, then sends what was said for its review. */
  async function playPractice(room: string, practiceId: string) {
    const signed = async (path: string, body: object, handler: (request: Request) => Promise<Response>) => {
      const text = JSON.stringify(body);
      const token = new AccessToken(VOICE.apiKey, VOICE.apiSecret);
      token.sha256 = createHash('sha256').update(text).digest('base64');
      const res = await handler(new Request(`${publicUrl}${path}`, { method: 'POST', body: text, headers: { authorization: `Bearer ${await token.toJwt()}` } }));
      if (!res.ok) throw new Error(`${path} answered ${res.status}`);
    };
    await signed('/practice/voice/begin', { room }, handlers.beginPractice);
    await new Promise((r) => setTimeout(r, PRACTICE_MS));
    const link = (await control.client.execute({ sql: 'SELECT org_id FROM practice_links WHERE practice_id = ?', args: [practiceId] })).rows[0];
    if (!link) return;
    const row = (await (await control.openOrgDb(String(link.org_id))).execute({ sql: 'SELECT owner FROM practice_calls WHERE id = ?', args: [practiceId] })).rows[0];
    const lines = practiceLines(JSON.parse(String(row!.owner)) as PracticeOwner);
    await signed('/practice/voice/finish', { room, seconds: lines.at(-1)!.at + 5, endReason: 'user_left', lines }, handlers.finishPractice);
  }

  const app = new Hono();
  app.use(CALENDAR_FINISH_PATH, async (c, next) => {
    const sent = c.req.raw.clone();
    await next();
    // Recall's webhook starts the first sync on the live app.
    const orgId = ((await sent.json()) as { state?: string }).state?.split('.')[0];
    if (!orgId || !(await control.getOrg(orgId))) return;
    for (const calendar of await calendars.list(orgId, null)) await calendars.sync(orgId, calendar.id).catch(failed('calendar sync'));
  });
  app.on('POST', ['/orgs/:orgId/practice', '/orgs/:orgId/bookings/:bookingId/practice'], async (c) => {
    const bookingId = c.req.param('bookingId');
    const res = bookingId ? await handlers.practice(c.req.raw, c.req.param('orgId')!, bookingId) : await handlers.practiceIndustry(c.req.raw, c.req.param('orgId')!);
    if (!res.ok) return res;
    const started = (await res.json()) as { id: string; token: string };
    const { video } = JSON.parse(Buffer.from(started.token.split('.')[1]!, 'base64url').toString()) as { video: { room: string } };
    void playPractice(video.room, started.id).catch(failed('practice call'));
    return c.json({ ...started, token: VOICE_TOKEN }, res.status as 200);
  });
  for (const route of apiRoutes(handlers) as { path: string; method: string; handler: (c: unknown) => Promise<Response> }[])
    app.on(route.method === 'ALL' ? ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] : [route.method], [route.path], (c) => route.handler(c));

  const pastBooking = (orgId: string, bookingId: string, website: string) => {
    quick.add(website);
    return booking(orgId, bookingId);
  };

  return { control, app, calendars, meetings, connectUrl, authSecret: config.authSecret, publicUrl, live, usage, pastBooking, afterCall, files, listen: (port: number) => serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }) };
}

export type PreviewApi = Awaited<ReturnType<typeof openApi>>;

/** A practice call that goes well apart from two numbers the rep never asks for. */
export function practiceLines(owner: PracticeOwner) {
  const n = owner.numbers;
  const said = { leads: `About ${Math.round((n?.leads ?? 600) / 12)} a month.`, conv: `Maybe ${Math.max(1, Math.round((n?.conv ?? 0.3) * 10))} in ten.`, sale: `Around ${Math.round(n?.sale ?? 900).toLocaleString('en-US')} dollars.` };
  return callScript(
    {
      person: owner.name,
      goal: 'I want the phone to stop running my day.',
      problems: [{ lever: owner.problem.lever, problem: owner.problem.text, ask: owner.problem.ask, answer: owner.problem.text, quote: '', page: '' }],
      said: Object.fromEntries(LEVERS.flatMap((l) => (l in said ? [[l, { value: 0, quote: said[l as keyof typeof said] }]] : []))),
    },
    'You',
    owner.pushback,
  ).map(({ rep, text, at }) => ({ rep, text, at: at * 2 }));
}

/** Chat apps for notices: connecting one goes through the preview's own page. */
function exampleChannels(control: ControlDb, connectUrl: (tool: string, back: string) => string, publicUrl: string): NoticeChannels {
  return {
    platforms: [...NOTICE_PLATFORMS],
    async connect(orgId: string, userId: string, platform: NoticePlatform) {
      const db = await control.openOrgDb(orgId);
      const at = new Date().toISOString();
      await db.execute({
        sql: 'INSERT INTO notice_channels (user_id, platform, destination, label, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
        args: [userId, platform, `example-${platform}`, 'Your Agency', at],
      });
      return { kind: 'redirect', url: connectUrl(PLATFORM_NAMES[platform], `${publicUrl}/app/connections`) };
    },
    async list(orgId: string, userId: string) {
      const { rows } = await (await control.openOrgDb(orgId)).execute({ sql: 'SELECT platform, label, created_at FROM notice_channels WHERE user_id = ?', args: [userId] });
      return rows.map((r) => ({ platform: r.platform as NoticePlatform, label: String(r.label), connectedAt: String(r.created_at) }));
    },
    async remove(orgId: string, userId: string, platform: NoticePlatform) {
      return (await (await control.openOrgDb(orgId)).execute({ sql: 'DELETE FROM notice_channels WHERE user_id = ? AND platform = ?', args: [userId, platform] })).rowsAffected > 0;
    },
    send: async () => ({ sent: 0, failed: 0 }),
  } as unknown as NoticeChannels;
}
