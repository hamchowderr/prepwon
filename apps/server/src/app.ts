import { lookup } from 'node:dns/promises';
import { type Auth, signedInUser } from '@prepwon/auth';
import { type ControlDb, pastWorkInput, pastWorkStore } from '@prepwon/db';

import { Mastra } from '@mastra/core';
import { type Middleware, registerApiRoute } from '@mastra/core/server';
import { InMemoryStore, type MastraCompositeStore } from '@mastra/core/storage';
import {
  PLAYBOOK_TEMPLATES,
  PRACTICE_VOICE_PATHS,
  RUN_STALLED_MS,
  SERVICE_TEMPLATES,
  typedSite,
} from '@prepwon/domain';
import { z } from 'zod';

import { isMeetingLink, verifyRecallWebhook } from '@prepwon/meetings';
import { type ModelMeter, withModelMeter } from '@prepwon/models';

import { type AfterCallEvents, isAfterCallEvent, type RecallArtifactEvent } from './aftercall/events.ts';
import { callNotesAgent } from './aftercall/notes.ts';
import {
  DISCORD_CALLBACK_PATH,
  NOTICE_PLATFORMS,
  type NoticeChannels,
  noticeFinishPage,
  noticeFinishPath,
  type NoticePlatform,
  PLATFORM_NAMES,
  type SignInPlatform,
  SLACK_CALLBACK_PATH,
} from './notices/channels.ts';
import type { createDailyWorkflow } from './notices/daily.ts';
import type { Notify } from './notices/store.ts';
import { noticeStore } from './notices/store.ts';

import type { BotResult } from './bookings/bot.ts';
import { type RecordBy, recordByInput } from './bookings/record-by.ts';
import { bookingRemoval } from './bookings/remove.ts';
import { CALENDAR_CALLBACK_PATH, CALENDAR_FINISH_PAGE, CALENDAR_FINISH_PATH } from './calendar/oauth.ts';
import type { CalendarService } from './calendar/service.ts';
import { createFollowUpHandlers, type FollowUpAction, type FollowUpHandlers, readJson } from './followup/handlers.ts';
import type { PayLinksFor } from './followup/pay.ts';
import type { PracticeAudio } from './practice/audio.ts';
import { createPracticeHandlers, type PracticeConfig, type PracticeHandlers } from './practice/handlers.ts';
import { followUpAgent } from './followup/draft.ts';
import { followUpEmailAgent } from './followup/email.ts';
import { laterEmailAgent } from './followup/later.ts';
import type { PageFiles } from './followup/store.ts';
import { liveCallAgent } from './live/extract.ts';
import { type CallRecordingDeps, type CallRecordingHandlers, createCallRecordingHandlers } from './aftercall/recording.ts';
import { type CallReader, callReviewAgent, type CallReviewHandlers, createCallReviewHandlers } from './aftercall/review.ts';
import { practiceReviewAgent, type PracticeReader } from './practice/review.ts';
import { companyAgent, type CompanyDraft } from './company/profile.ts';
import { type AuditAction, type AuditHandlers, auditFeeInput, createAuditHandlers } from './audit/handlers.ts';
import { auditFeeStore } from './audit/store.ts';
import { keepsInput, keepsStore } from './company/keeps.ts';
import { openingInput, openingStore } from './company/opening.ts';
import { lookInput, lookStore, type SiteLook } from './company/look.ts';
import { readLimit } from './company/read-limit.ts';
import { companyResearch } from './company/research.ts';
import { companyEdit, companyStore } from './company/store.ts';
import { orgLibrary, playbookInput, playbookPatch, serviceInput, servicePatch } from './library.ts';

import { createLiveHandlers, type LiveAction, type LiveHandlers } from './live/handlers.ts';
import type { LiveCalls } from './live/service.ts';
import { checklistAgent } from './report/checklist.ts';
import { problemsAgent } from './report/problems.ts';
import { createReportResearchWorkflow } from './report/research.ts';
import type { createBookingWorkflow } from './report/workflow.ts';
import { type CallAudioDeps, type CallAudioHandlers, createCallAudioHandlers } from './aftercall/audio.ts';
import { readGivenCall, saveGivenCall } from './aftercall/given.ts';
import type { createAfterCallWorkflow } from './aftercall/workflow.ts';
import { moveRecordingInput } from './desktop/move.ts';
import { nameRecording, nameRecordingInput } from './desktop/name.ts';
import { recordingStarter, type StartDeps, startRecordingInput } from './desktop/start.ts';
import { siteUrl } from './site.ts';
import type { UsageMeter } from './usage/caps.ts';

/** A bot can still be added this long after a meeting starts: calls run late. */
const BOT_LATE_MS = 60 * 60_000;

export interface ServerDeps {
  control: ControlDb;
  auth: Auth;
  /** Runs a booking's workflow (research, report, meeting bot), without waiting. Without it, running a report again answers 503. */
  onBooking?: (orgId: string, bookingId: string) => Promise<unknown>;
  /** Called, without waiting, when a rep removes a coming call or puts it back. */
  onBookingChange?: (orgId: string, bookingId: string, change: 'moved' | 'cancelled') => Promise<unknown>;
  /** Adds a bot to a booked call that has none. Without it, that route answers 503. */
  addBot?: (orgId: string, bookingId: string) => Promise<BotResult>;
  /** Sets how a call is recorded; null for an unknown one. Without it, that route answers 503. */
  recordBy?: (orgId: string, bookingId: string, by: RecordBy, calendars?: CalendarService) => Promise<BotResult | null>;
  /** Reads a website and drafts what the company sells. Without it, drafting answers 503. */
  draftCompany?: (website: string) => Promise<CompanyDraft>;
  /** Reads a website's logo and colours. Without it, reading them answers 503. */
  readLook?: (website: string) => Promise<SiteLook>;
  /** Whether a typed website's name exists. Looked up on the internet unless given. */
  siteExists?: (host: string) => Promise<boolean>;
  /** Reps' calendars through Recall Calendar V2. Without it, the calendar routes answer 503. */
  calendars?: CalendarService;
  /** Recall's webhook signing secret (`whsec_...`), for calendar.* events. */
  recallWebhookSecret?: string;
  /** Where a rep lands after the calendar sign-in. */
  appUrl?: string;
  /** Live calls: the bots' transcripts, the rep's view and the prospect's screen. Without it, those routes answer 503. */
  live?: LiveCalls;
  /** Signs the prospect screen's links. */
  screenSecret?: string;
  /** The server's public URL, for the prospect screen's link. */
  publicUrl?: string;
  /** Where follow-up pages are kept (the org workspace). Without it, those routes answer 503. */
  followUpFiles?: PageFiles;
  /** Writes follow-up pages. Default: the follow-up agent. */
  followUpWriter?: Pick<import('@mastra/core/agent').Agent, 'generate'>;
  /** Writes follow-up emails. Default: the follow-up email agent. */
  followUpEmailWriter?: Pick<import('@mastra/core/agent').Agent, 'generate'>;
  /** Makes pay links in each org's connected Stripe. Without it, reps paste their own. */
  payLinks?: PayLinksFor | null;
  /** Recall's recording and transcript events: notes after the call. Without it, those events are ignored. */
  afterCall?: AfterCallEvents;
  /** Writes the notes and the page draft of one call. Without it, typed notes answer 503. */
  startAfterCall?: (orgId: string, callId: string) => Promise<unknown>;
  /** Copies of notices in Slack, Teams, Telegram and Discord. Without it, those routes answer 503. */
  noticeChannels?: NoticeChannels;
  /** Tells reps when a prospect opens or accepts a follow-up page. Without it, no one is told. */
  notify?: Notify;
  /** Practice calls through LiveKit. Without it, those routes answer 503. */
  /** Where real calls' recordings are played from and deleted. */
  recordings?: CallRecordingDeps['recordings'];
  /** Makes uploads for calls recorded on reps' own computers. Without it, that route answers 503. */
  desktop?: StartDeps['recall'] | null;
  /** Turns an audio file of a call into words. Without it, only a pasted transcript can be added. */
  transcribe?: CallAudioDeps['transcribe'];
  practice?: PracticeConfig | null;
  /** Records practice calls. */
  practiceAudio?: PracticeAudio | null;
  /** Finds the lines practice reviews are built from. Default: the practice review agent. */
  practiceReader?: PracticeReader;
  /** Reads a real call for its review. Default: the call review agent. */
  callReader?: CallReader;
  /** Monthly caps on the platform's keys; without it nothing is capped. */
  usage?: UsageMeter;
}

export interface Handlers extends LiveHandlers, FollowUpHandlers, PracticeHandlers, CallReviewHandlers, CallRecordingHandlers, CallAudioHandlers, AuditHandlers {
  /** Better Auth's handler for everything under /api/auth. */
  auth(request: Request): Promise<Response>;
  /** The org's playbooks, services and the shared library, for signed-in members. */
  library(request: Request, orgId: string, kind: LibraryKind, itemId?: string): Promise<Response>;
  /** The org's company profile (read it, draft it from a website, edit and approve the draft) and how its prospect pages look. */
  company(request: Request, orgId: string, action?: CompanyAction): Promise<Response>;
  /** Before setup: POST starts reading a company's website, GET ?website= says how far it is and what it found. */
  companyResearch(request: Request): Promise<Response>;
  /** A rep's calendars: list, connect, disconnect, and a calendar's upcoming events. */
  calendars(request: Request, orgId: string, calendarId?: string, action?: 'connect' | 'events' | 'skip' | 'sales', eventId?: string): Promise<Response>;
  /** The provider's answer to a calendar sign-in, passed on to the web app, which knows who is signed in. */
  calendarCallback(request: Request): Promise<Response>;
  /** Connects the calendar, for the person who started the sign-in only. */
  calendarFinish(request: Request): Promise<Response>;
  /** Recall's calendar.sync_events and calendar.update webhooks. */
  recallWebhook(request: Request): Promise<Response>;
  /** The signed-in member's newest notices: their own and the org-wide ones. */
  notices(request: Request, orgId: string): Promise<Response>;
  usage(request: Request, orgId: string): Promise<Response>;
  /** The member's own chat apps for notices: list, connect, disconnect. */
  noticeChannels(request: Request, orgId: string, platform?: string, action?: 'connect'): Promise<Response>;
  /** Slack's or Discord's answer to a sign-in, passed on to the web app, which knows who is signed in. */
  noticeCallback(request: Request, platform: SignInPlatform): Promise<Response>;
  /** The web app hands that answer back with the person's session; only who started the sign-in can finish it. */
  noticeFinish(request: Request, platform: SignInPlatform): Promise<Response>;
  /** The Teams and Telegram bots' webhooks. */
  noticeWebhook(request: Request, platform: 'teams' | 'telegram'): Promise<Response>;
  /** Runs a booking's report again, for a rep whose report has gaps. Answers 202 and works in the background. */
  rerunReport(request: Request, orgId: string, bookingId: string): Promise<Response>;
  /** Takes what the rep typed about a call with no recording, or its transcript. Answers 202 and writes the notes and the page in the background. */
  typedNotes(request: Request, orgId: string, bookingId: string): Promise<Response>;
  /** Adds a meeting bot to a call that has none. */
  addBot(request: Request, orgId: string, bookingId: string): Promise<Response>;
  /** Sets a call to be recorded by the bot, on a computer, or not at all. */
  recordBy(request: Request, orgId: string, bookingId: string): Promise<Response>;
  removeBookings(request: Request, orgId: string): Promise<Response>;
  /** Lets a rep's desktop app record a call: answers with a token for that one recording. */
  startRecording(request: Request, orgId: string): Promise<Response>;
  nameRecording(request: Request, orgId: string, recordingId: string): Promise<Response>;
  /** Tells a rep's app whether a recording that is over is saved, and whether its notes are ready. */
  checkRecording(request: Request, orgId: string, recordingId: string): Promise<Response>;
  /** Moves what was recorded on a computer from this call to the one it really is, for the rep who recorded it or an owner. */
  moveRecording(request: Request, orgId: string, bookingId: string): Promise<Response>;
}

const checkRecordingInput = z.strictObject({ giveUp: z.boolean().default(false) });
export const calendarSkipInput = z.strictObject({ scope: z.enum(['event', 'series']) });
export const calendarSalesInput = z.strictObject({ sales: z.boolean().nullable(), bot: z.boolean().optional() });
/** Calls to take off the lists, or with `undo` to put back. */
export const removeInput = z.strictObject({ ids: z.array(z.string().min(1)).min(1).max(1000), notSales: z.boolean().optional(), undo: z.boolean().optional() });
export const calendarFinishInput = z.strictObject({ state: z.string().min(1).max(512), code: z.string().min(1).max(4096) });
export const noticeFinishInput = z.strictObject({ state: z.string().min(1).max(512), code: z.string().min(1).max(4096), addedToServer: z.boolean().optional() });
export const calendarConnectInput = z.strictObject({ platform: z.enum(['google_calendar', 'microsoft_outlook']) });

export type CompanyAction = 'draft' | 'approve' | 'look' | 'read-look' | 'audit-fee' | 'keeps' | 'past-work' | 'opening';

const siteInput = z.string().transform((value, ctx) => siteUrl(value) ?? (ctx.addIssue({ code: 'custom', message: 'Give a website like acme.com' }), z.NEVER));

/** Which website to draft from: the org's own unless another is given. `found`: take what was read before setup, and read nothing. */
export const draftInput = z.strictObject({ website: siteInput.optional(), found: z.boolean().optional() });

/** The website of a company that has no organisation yet. */
export const researchInput = z.strictObject({ website: siteInput });

export type LibraryKind = 'templates' | 'playbooks' | 'services';

const json = (body: unknown, status = 200) => Response.json(body, { status });

/** Parses a JSON body against a schema, or answers 400. */
const rerunInput = z.strictObject({ website: z.string().max(500).optional() });

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Whether a name is on the internet. Only a sure "no such name" says no: a slow lookup must not turn a real site away. */
async function nameExists(host: string): Promise<boolean> {
  try {
    await lookup(host);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ENOTFOUND';
  }
}

async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<{ data: T } | { error: Response }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { error: json({ error: 'invalid', message: 'The body is not JSON' }, 400) };
  }
  const parsed = schema.safeParse(body);
  if (parsed.success) return { data: parsed.data };
  const issue = parsed.error.issues[0];
  return { error: json({ error: 'invalid', message: issue ? `${issue.path.join('.') || 'body'}: ${issue.message}` : 'Invalid body' }, 400) };
}

export function createHandlers({
  control,
  auth,
  onBooking,
  onBookingChange,
  addBot,
  recordBy,
  draftCompany,
  readLook,
  siteExists = nameExists,
  calendars,
  recallWebhookSecret,
  appUrl,
  live,
  screenSecret,
  publicUrl,
  followUpFiles,
  followUpWriter,
  followUpEmailWriter,
  payLinks,
  afterCall,
  startAfterCall,
  noticeChannels,
  notify,
  recordings,
  practice,
  practiceAudio,
  practiceReader,
  callReader,
  transcribe,
  usage,
  desktop,
}: ServerDeps): Handlers {
  const startRecording = desktop && recordingStarter({ control, recall: desktop, publicUrl: publicUrl ?? '', usage });
  const research = draftCompany && companyResearch(control.client, draftCompany);
  const mayRead = readLimit();
  const readTooMany = () => json({ error: 'too_many', message: 'You had many websites read today. Try again tomorrow.' }, 429);

  /**
   * The signed-in user's role in the org, or the answer to send instead:
   * 401 signed out, 404 not a member (another org's data is not found), 403 a
   * write by someone who is not an owner.
   */
  async function access(
    request: Request,
    orgId: string,
    options: { memberWrites?: boolean } = {},
  ): Promise<{ userId: string; method: string; role: string } | { error: Response }> {
    const user = await signedInUser(auth, request.headers);
    if (!user) return { error: json({ error: 'unauthorized' }, 401) };
    const role = (await control.orgsForUser(user.id)).find((o) => o.id === orgId)?.role;
    if (!role) return { error: json({ error: 'not_found' }, 404) };
    const method = request.method.toUpperCase();
    if (method !== 'GET' && role !== 'owner' && !options.memberWrites) return { error: json({ error: 'forbidden', message: 'Only an owner can change this' }, 403) };
    return { userId: user.id, method, role };
  }

  return {
    // Reps switch the prospect screen's numbers on their own calls, so members may write there.
    ...createLiveHandlers({
      live,
      access: (request, orgId) => access(request, orgId, { memberWrites: true }),
      screenSecret: screenSecret ?? '',
      appUrl: appUrl ?? publicUrl ?? '',
    }),
    // Reps write and send their own follow-up pages, so members may write there.
    ...createFollowUpHandlers({
      control,
      access: (request, orgId) => access(request, orgId, { memberWrites: true }),
      files: followUpFiles,
      agent: followUpWriter ?? followUpAgent,
      emailAgent: followUpEmailWriter ?? followUpEmailAgent,
      secret: screenSecret ?? '',
      appUrl: appUrl ?? publicUrl ?? '',
      payLinks,
      notify,
    }),
    // Reps make and share their own audits, so members may write there.
    ...createAuditHandlers({ control, access: (request, orgId) => access(request, orgId, { memberWrites: true }), secret: screenSecret ?? '', appUrl: appUrl ?? publicUrl ?? '' }),
    // Reps start their own practice calls, so members may write there.
    ...createCallRecordingHandlers({ control, access, recordings }),
    ...createCallAudioHandlers({ control, access: (request, orgId) => access(request, orgId, { memberWrites: true }), transcribe, usage }),
    ...createCallReviewHandlers({ control, access: (request, orgId) => access(request, orgId, { memberWrites: true }), usage, reader: callReader ?? callReviewAgent }),
    ...createPracticeHandlers({ control, access: (request, orgId) => access(request, orgId, { memberWrites: true }), practice, audio: practiceAudio, usage, reader: practiceReader ?? practiceReviewAgent }),
    auth: (request) => auth.handler(request),

    async library(request, orgId, kind, itemId) {
      // Members read; only owners change what the org sells and at what price.
      const a = await access(request, orgId);
      if ('error' in a) return a.error;
      const { method } = a;

      if (kind === 'templates') {
        return method === 'GET' ? json({ playbooks: PLAYBOOK_TEMPLATES, services: SERVICE_TEMPLATES }) : json({ error: 'method_not_allowed' }, 405);
      }
      const lib = orgLibrary(await control.openOrgDb(orgId));
      const missing = () => json({ error: 'not_found' }, 404);

      if (kind === 'playbooks') {
        if (!itemId && method === 'GET') return json({ playbooks: await lib.playbooks() });
        if (!itemId && method === 'POST') {
          const b = await readBody(request, playbookInput);
          return 'error' in b ? b.error : json(await lib.addPlaybook(b.data), 201);
        }
        if (itemId && method === 'PATCH') {
          const b = await readBody(request, playbookPatch);
          if ('error' in b) return b.error;
          return (await lib.updatePlaybook(itemId, b.data).then((p) => p && json(p))) ?? missing();
        }
        if (itemId && method === 'DELETE') return (await lib.removePlaybook(itemId)) ? new Response(null, { status: 204 }) : missing();
      } else {
        if (!itemId && method === 'GET') return json({ services: await lib.services() });
        if (!itemId && method === 'POST') {
          const b = await readBody(request, serviceInput);
          return 'error' in b ? b.error : json(await lib.addService(b.data), 201);
        }
        if (itemId && method === 'PATCH') {
          const b = await readBody(request, servicePatch);
          if ('error' in b) return b.error;
          return (await lib.updateService(itemId, b.data).then((x) => x && json(x))) ?? missing();
        }
        if (itemId && method === 'DELETE') return (await lib.removeService(itemId)) ? new Response(null, { status: 204 }) : missing();
      }
      return json({ error: 'method_not_allowed' }, 405);
    },

    async company(request, orgId, action) {
      const a = await access(request, orgId);
      if ('error' in a) return a.error;
      const db = await control.openOrgDb(orgId);
      const store = companyStore(db);
      const none = () => json({ error: 'not_found', message: 'There is no draft yet' }, 404);

      if (!action && a.method === 'GET') return json((await store.get()) ?? { website: null, draft: null, approved: null });
      if (!action && a.method === 'PUT') {
        const b = await readBody(request, companyEdit);
        if ('error' in b) return b.error;
        return (await store.editDraft(b.data).then((p) => p && json(p))) ?? none();
      }
      if (action === 'draft' && a.method === 'POST') {
        const b = await readBody(request, draftInput);
        if ('error' in b) return b.error;
        const website = b.data.website ?? siteUrl((await control.getOrg(orgId))?.website ?? '');
        if (!website) return json({ error: 'invalid', message: 'website: the organisation has no website, so give one' }, 400);
        if (!draftCompany) return json({ error: 'unavailable', message: 'Drafting is not set up on this server' }, 503);
        if (b.data.found) {
          const { draft } = await research!.get(website);
          return draft ? json(await store.saveDraft(draft), 201) : none();
        }
        if (!(await mayRead(a.userId))) return readTooMany();
        try {
          return json(await store.saveDraft(await draftCompany(website)), 201);
        } catch (error) {
          console.warn(`[COMPANY] draft failed for ${orgId}: ${error instanceof Error ? error.message : String(error)}`);
          return json({ error: 'draft_failed', message: 'The website could not be read. Check the address and try again.' }, 502);
        }
      }
      if (action === 'look' && a.method === 'GET') return json({ look: await lookStore(db).get() });
      if (action === 'look' && a.method === 'PUT') {
        const b = await readBody(request, lookInput);
        if ('error' in b) return b.error;
        return json({ look: await lookStore(db).save(b.data) });
      }
      if (action === 'audit-fee' && a.method === 'GET') return json({ fee: await auditFeeStore(db).get() });
      if (action === 'audit-fee' && a.method === 'PUT') {
        const b = await readBody(request, auditFeeInput);
        if ('error' in b) return b.error;
        return json({ fee: await auditFeeStore(db).save(b.data.fee) });
      }
      if (action === 'keeps' && a.method === 'GET') return json({ answers: await keepsStore(db).get() });
      if (action === 'keeps' && a.method === 'PUT') {
        const b = await readBody(request, keepsInput);
        if ('error' in b) return b.error;
        return json({ answers: await keepsStore(db).save(b.data.answers) });
      }
      if (action === 'past-work' && a.method === 'GET') return json({ work: await pastWorkStore(db).list() });
      if (action === 'past-work' && a.method === 'PUT') {
        const b = await readBody(request, pastWorkInput);
        if ('error' in b) return b.error;
        return json({ work: await pastWorkStore(db).save(b.data.work) });
      }
      if (action === 'opening' && a.method === 'GET') return json({ lines: await openingStore(db).get() });
      if (action === 'opening' && a.method === 'PUT') {
        const b = await readBody(request, openingInput);
        if ('error' in b) return b.error;
        return json({ lines: await openingStore(db).save(b.data.lines) });
      }
      if (action === 'read-look' && a.method === 'POST') {
        const website = (await store.get())?.website ?? siteUrl((await control.getOrg(orgId))?.website ?? '');
        if (!website) return json({ error: 'invalid', message: 'Your company has no website set.' }, 400);
        if (!readLook) return json({ error: 'unavailable', message: 'Reading a website is not set up on this server.' }, 503);
        if (!(await mayRead(a.userId))) return readTooMany();
        try {
          return json(await readLook(website));
        } catch (error) {
          console.warn(`[COMPANY] look not read for ${orgId}: ${error instanceof Error ? error.message : String(error)}`);
          return json({ error: 'read_failed', message: 'Your website could not be read. Add your logo and colors below.' }, 502);
        }
      }
      if (action === 'approve' && a.method === 'POST') return (await store.approve(a.userId).then((p) => p && json(p))) ?? none();
      return json({ error: 'method_not_allowed' }, 405);
    },

    async companyResearch(request) {
      const user = await signedInUser(auth, request.headers);
      if (!user) return json({ error: 'unauthorized' }, 401);
      if (!research) return json({ error: 'unavailable', message: 'Reading websites is not set up on this server' }, 503);
      if (request.method === 'POST') {
        const b = await readBody(request, researchInput);
        if ('error' in b) return b.error;
        // Asking again for a website that was read, or is being read, costs nothing.
        const { status } = await research.get(b.data.website);
        if ((status === 'none' || status === 'failed') && !(await mayRead(user.id))) return readTooMany();
        return json(await research.start(b.data.website), 202);
      }
      const asked = siteUrl(new URL(request.url).searchParams.get('website') ?? '');
      return asked ? json(await research.get(asked)) : json({ error: 'invalid', message: 'website: Give a website like acme.com' }, 400);
    },

    async calendars(request, orgId, calendarId, action, eventId) {
      // Each rep connects and removes their own calendar; an owner sees and removes any in the org.
      const a = await access(request, orgId, { memberWrites: true });
      if ('error' in a) return a.error;
      if (!calendars) return json({ error: 'unavailable', message: 'Calendars are not set up on this server' }, 503);
      const owner = a.role === 'owner';

      if (!calendarId && !action && a.method === 'GET') {
        return json({ platforms: calendars.platforms, calendars: (await calendars.list(orgId, owner ? null : a.userId)).map((c) => ({ ...c, mine: c.userId === a.userId })) });
      }
      if (action === 'connect' && a.method === 'POST') {
        const b = await readBody(request, calendarConnectInput);
        if ('error' in b) return b.error;
        if (!calendars.platforms.includes(b.data.platform)) return json({ error: 'invalid', message: 'platform: this calendar is not available' }, 400);
        return json({ url: (await calendars.connect(orgId, a.userId, b.data.platform)).toString() });
      }
      if (!calendarId) return json({ error: 'method_not_allowed' }, 405);
      const calendar = await calendars.get(orgId, calendarId);
      if (!calendar || (!owner && calendar.userId !== a.userId)) return json({ error: 'not_found' }, 404);
      if (action === 'events' && a.method === 'GET') return json({ events: await calendars.upcoming(orgId, calendar) });
      if (action === 'skip' && eventId && (a.method === 'POST' || a.method === 'DELETE')) {
        const b = await readBody(request, calendarSkipInput);
        if ('error' in b) return b.error;
        const done = a.method === 'POST' ? await calendars.skip(orgId, calendar, eventId, b.data.scope) : await calendars.unskip(orgId, calendar, eventId, b.data.scope);
        return done ? json({ ok: true }) : json({ error: 'not_found', message: 'No upcoming meeting (or series) with that id on this calendar' }, 404);
      }
      if (action === 'sales' && eventId && a.method === 'POST') {
        const b = await readBody(request, calendarSalesInput);
        if ('error' in b) return b.error;
        return (await calendars.markSales(orgId, calendar, eventId, b.data.sales, { bot: b.data.bot }))
          ? json({ ok: true })
          : json({ error: 'not_found', message: 'No upcoming meeting with that id on this calendar' }, 404);
      }
      if (!action && a.method === 'DELETE') {
        await calendars.remove(orgId, calendar.id);
        return new Response(null, { status: 204 });
      }
      return json({ error: 'method_not_allowed' }, 405);
    },

    async calendarCallback(request) {
      const q = new URL(request.url).searchParams;
      const [state, code] = [q.get('state'), q.get('code')];
      const to = new URL(state && code ? CALENDAR_FINISH_PAGE : '/app/calendar', appUrl ?? new URL(request.url).origin);
      if (state && code) {
        to.searchParams.set('state', state);
        to.searchParams.set('code', code);
      } else to.searchParams.set('calendar', 'failed');
      return new Response(null, { status: 302, headers: { location: to.toString(), 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
    },

    async calendarFinish(request) {
      const user = await signedInUser(auth, request.headers);
      if (!user) return json({ error: 'unauthorized' }, 401);
      if (!calendars) return json({ error: 'unavailable', message: 'Calendars are not set up on this server' }, 503);
      const b = await readBody(request, calendarFinishInput);
      if ('error' in b) return b.error;
      try {
        return json({ connected: (await calendars.callback(b.data.state, b.data.code, user.id)) !== null });
      } catch (error) {
        console.warn(`[CALENDAR] sign-in failed: ${error instanceof Error ? error.message : String(error)}`);
        return json({ connected: false });
      }
    },

    async notices(request, orgId) {
      const a = await access(request, orgId);
      if ('error' in a) return a.error;
      if (a.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
      return json({ notices: await noticeStore(control).list(orgId, a.userId) });
    },

    async usage(request, orgId) {
      const a = await access(request, orgId);
      if ('error' in a) return a.error;
      if (a.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
      if (!usage) return json({ error: 'unavailable', message: 'Usage is not counted on this server' }, 503);
      return json(await usage.summary(orgId));
    },

    async noticeChannels(request, orgId, platform, action) {
      // Each rep links and unlinks their own accounts.
      const a = await access(request, orgId, { memberWrites: true });
      if ('error' in a) return a.error;
      if (!noticeChannels) return json({ error: 'unavailable', message: 'Chat apps are not set up on this server' }, 503);
      if (!platform && a.method === 'GET') {
        return json({ platforms: noticeChannels.platforms, channels: await noticeChannels.list(orgId, a.userId) });
      }
      if (!platform || !(NOTICE_PLATFORMS as readonly string[]).includes(platform)) return json({ error: 'not_found' }, 404);
      const p = platform as NoticePlatform;
      if (action === 'connect' && a.method === 'POST') {
        if (!noticeChannels.platforms.includes(p)) return json({ error: 'unavailable', message: `${PLATFORM_NAMES[p]} is not set up on this server` }, 503);
        return json(await noticeChannels.connect(orgId, a.userId, p));
      }
      if (!action && a.method === 'DELETE') return (await noticeChannels.remove(orgId, a.userId, p)) ? new Response(null, { status: 204 }) : json({ error: 'not_found' }, 404);
      return json({ error: 'method_not_allowed' }, 405);
    },

    async noticeCallback(request, platform) {
      const q = new URL(request.url).searchParams;
      const [state, code] = [q.get('state'), q.get('code')];
      const answered = state && code && !q.get('error');
      const to = new URL(answered ? noticeFinishPage(platform) : '/app/connections', appUrl ?? new URL(request.url).origin);
      if (answered) {
        to.searchParams.set('state', state);
        to.searchParams.set('code', code);
        if (q.has('guild_id')) to.searchParams.set('added', '1');
      } else to.searchParams.set(platform, 'failed');
      return new Response(null, { status: 302, headers: { location: to.toString(), 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
    },

    async noticeFinish(request, platform) {
      const user = await signedInUser(auth, request.headers);
      if (!user) return json({ error: 'unauthorized' }, 401);
      if (!noticeChannels) return json({ error: 'unavailable', message: 'Chat apps are not set up on this server' }, 503);
      const b = await readBody(request, noticeFinishInput);
      if ('error' in b) return b.error;
      try {
        const r: { linked: boolean; reason?: string; next?: string } =
          platform === 'slack' ? await noticeChannels.finishSlack(b.data, user.id) : await noticeChannels.finishDiscord(b.data, user.id);
        return json(r.next ? { next: r.next } : { result: r.linked ? 'connected' : (r.reason ?? 'failed') });
      } catch (error) {
        console.warn(`[NOTICES] ${PLATFORM_NAMES[platform]} sign-in failed: ${error instanceof Error ? error.message : String(error)}`);
        return json({ result: 'failed' });
      }
    },

    noticeWebhook(request, platform) {
      if (!noticeChannels) return Promise.resolve(json({ error: 'unavailable' }, 503));
      return noticeChannels.webhook(platform, request);
    },

    async rerunReport(request, orgId, bookingId) {
      const a = await access(request, orgId, { memberWrites: true });
      if ('error' in a) return a.error;
      if (a.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      if (!onBooking) return json({ error: 'unavailable', message: 'Reports are not set up on this server' }, 503);
      const text = await request.text();
      const parsed = rerunInput.safeParse(text ? safeJson(text) : {});
      if (!parsed.success) return json({ error: 'invalid', message: 'Invalid body' }, 400);
      const given = parsed.data;
      const db = await control.openOrgDb(orgId);
      const { rows } = await db.execute({
        sql: 'SELECT b.cancelled_at, r.status FROM bookings b LEFT JOIN reports r ON r.booking_id = b.id WHERE b.id = ?',
        args: [bookingId],
      });
      const row = rows[0];
      if (!row) return json({ error: 'not_found' }, 404);
      if (row.cancelled_at != null) return json({ error: 'cancelled', message: 'This meeting was cancelled' }, 409);
      // With a website, the report is made from it: a guest with a personal email came without one.
      let website: string | null = null;
      if (given.website !== undefined) {
        website = typedSite(given.website);
        if (!website) return json({ error: 'invalid', message: "Type the business's own website, like ridgeroofing.com." }, 400);
        if (!(await siteExists(new URL(website).hostname))) return json({ error: 'invalid', message: 'There is no website at that address. Check the spelling.' }, 400);
      }
      // Claim the report, noting the status it had: a second press while it runs finds it researching and starts nothing.
      // One a server restart cut off can be claimed again once it has stood still for a while.
      const now = Date.now();
      const claimed = await db.execute({
        sql: "UPDATE reports SET status = 'researching', run = json_object('was', CASE status WHEN 'researching' THEN coalesce(json_extract(run, '$.was'), 'incomplete') ELSE status END), updated_at = ? WHERE booking_id = ? AND (status != 'researching' OR updated_at < ?) RETURNING id",
        args: [new Date(now).toISOString(), bookingId, new Date(now - RUN_STALLED_MS).toISOString()],
      });
      if (row.status != null && !claimed.rows[0]) return json({ error: 'running', message: 'This report is being made' }, 409);
      if (website) {
        await db.execute({
          sql: "UPDATE bookings SET prospect_website = ?, payload = json_set(payload, '$.website', ?) WHERE id = ?",
          args: [website, website, bookingId],
        });
      }
      // The booking workflow is safe to run again: the bot and CRM steps find their rows and do nothing twice.
      onBooking(orgId, bookingId).catch((error: unknown) => {
        console.error(`[BOOKING] report rerun failed for ${bookingId}: ${error instanceof Error ? error.message : String(error)}`);
      });
      return json({ status: 'researching' }, 202);
    },

    async typedNotes(request, orgId, bookingId) {
      const a = await access(request, orgId, { memberWrites: true });
      if ('error' in a) return a.error;
      if (a.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      if (!startAfterCall) return json({ error: 'unavailable', message: 'Call notes are not set up on this server' }, 503);
      const call = readGivenCall(await readJson(request));
      if ('error' in call) return json({ error: 'invalid', message: call.error }, 400);
      const db = await control.openOrgDb(orgId);
      if (!(await db.execute({ sql: 'SELECT 1 FROM bookings WHERE id = ?', args: [bookingId] })).rows[0]) return json({ error: 'not_found' }, 404);
      const callId = await saveGivenCall(db, { bookingId, userId: a.userId, call });
      if (!callId) return json({ error: 'exists', message: 'This call already has notes' }, 409);
      startAfterCall(orgId, callId).catch((error: unknown) => {
        console.error(`[AFTER-CALL] given notes failed for ${bookingId}: ${error instanceof Error ? error.message : String(error)}`);
      });
      return json({ status: 'writing' }, 202);
    },

    async addBot(request, orgId, bookingId) {
      const a = await access(request, orgId, { memberWrites: true });
      if ('error' in a) return a.error;
      if (a.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      if (!addBot) return json({ error: 'unavailable', message: 'Meeting bots are not set up on this server' }, 503);
      const db = await control.openOrgDb(orgId);
      const row = (await db.execute({ sql: 'SELECT meeting_url, starts_at, cancelled_at FROM bookings WHERE id = ?', args: [bookingId] })).rows[0];
      if (!row) return json({ error: 'not_found' }, 404);
      if (row.cancelled_at != null) return json({ error: 'cancelled', message: 'This meeting was cancelled.' }, 409);
      const startsAt = Date.parse(String(row.starts_at));
      if (!(startsAt > Date.now() - BOT_LATE_MS)) return json({ error: 'over', message: 'This meeting is over.' }, 409);
      if (!isMeetingLink(String(row.meeting_url ?? ''))) {
        return json({ error: 'no_link', message: 'This meeting has no Zoom, Google Meet or Teams link. Add one to it on your calendar.' }, 409);
      }
      const { status, note } = await addBot(orgId, bookingId);
      return json({ status, note });
    },

    async recordBy(request, orgId, bookingId) {
      const a = await access(request, orgId, { memberWrites: true });
      if ('error' in a) return a.error;
      if (a.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      if (!recordBy) return json({ error: 'unavailable', message: 'Meeting bots are not set up on this server' }, 503);
      const b = await readBody(request, recordByInput);
      if ('error' in b) return b.error;
      const db = await control.openOrgDb(orgId);
      const row = (await db.execute({ sql: 'SELECT starts_at, cancelled_at FROM bookings WHERE id = ?', args: [bookingId] })).rows[0];
      if (!row) return json({ error: 'not_found' }, 404);
      if (row.cancelled_at != null) return json({ error: 'cancelled', message: 'This meeting was cancelled.' }, 409);
      if (!(Date.parse(String(row.starts_at)) > Date.now() - BOT_LATE_MS)) return json({ error: 'over', message: 'This meeting is over.' }, 409);
      try {
        const done = await recordBy(orgId, bookingId, b.data.by, calendars);
        return done ? json({ status: done.status, note: done.note }) : json({ error: 'not_found' }, 404);
      } catch (error) {
        console.warn(`[BOOKING] recording choice not saved for ${bookingId}: ${error instanceof Error ? error.message : String(error)}`);
        return json({ error: 'bot_failed' }, 502);
      }
    },

    async startRecording(request, orgId) {
      // Reps record their own calls, so members may write there.
      const a = await access(request, orgId, { memberWrites: true });
      if ('error' in a) return a.error;
      if (a.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      if (!startRecording) return json({ error: 'unavailable', message: 'Recording on a computer is not set up on this server' }, 503);
      const b = await readBody(request, startRecordingInput);
      if ('error' in b) return b.error;
      if (b.data.bookingId && recordBy) {
        try {
          // Never two recordings of one call: its bot goes first.
          await recordBy(orgId, b.data.bookingId, 'computer', calendars);
        } catch (error) {
          console.warn(`[DESKTOP] bot not taken off ${b.data.bookingId}: ${error instanceof Error ? error.message : String(error)}`);
          return json({ error: 'bot', message: 'The meeting bot is still on this call, so it does the recording.' }, 409);
        }
      }
      const r = await startRecording(orgId, a.userId, b.data.id, b.data.bookingId, b.data.chatNote);
      if (r.ok) return json({ id: r.id, callId: r.callId, uploadToken: r.uploadToken }, 201);
      return json({ error: r.error, message: r.message }, { not_found: 404, over: 409, cap: 409, recall: 502 }[r.error]);
    },

    async nameRecording(request, orgId, recordingId) {
      const a = await access(request, orgId, { memberWrites: true });
      if ('error' in a) return a.error;
      if (a.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      const b = await readBody(request, nameRecordingInput);
      if ('error' in b) return b.error;
      const bookingId = await nameRecording(control, orgId, a.userId, recordingId, b.data);
      return bookingId ? json({ bookingId }) : json({ error: 'not_found' }, 404);
    },

    async checkRecording(request, orgId, recordingId) {
      const a = await access(request, orgId, { memberWrites: true });
      if ('error' in a) return a.error;
      if (a.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      if (!afterCall) return json({ error: 'unavailable' }, 503);
      const b = await readBody(request, checkRecordingInput);
      if ('error' in b) return b.error;
      try {
        const found = await afterCall.checkRecording(orgId, a.userId, recordingId, b.data.giveUp);
        return found ? json(found) : json({ error: 'not_found' }, 404);
      } catch (error) {
        console.warn(`[DESKTOP] recording ${recordingId} not checked: ${error instanceof Error ? error.message : String(error)}`);
        return json({ error: 'recall' }, 502);
      }
    },

    async moveRecording(request, orgId, bookingId) {
      const a = await access(request, orgId, { memberWrites: true });
      if ('error' in a) return a.error;
      if (a.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      if (!afterCall) return json({ error: 'unavailable' }, 503);
      const b = await readBody(request, moveRecordingInput);
      if ('error' in b) return b.error;
      const done = await afterCall.moveRecording(orgId, { userId: a.userId, owner: a.role === 'owner' }, bookingId, b.data.to);
      return done.ok ? json({ left: done.left }) : json({ error: done.error, message: done.message }, done.error === 'refused' ? 409 : 404);
    },

    async removeBookings(request, orgId) {
      const a = await access(request, orgId, { memberWrites: true });
      if ('error' in a) return a.error;
      if (a.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      const b = await readBody(request, removeInput);
      if ('error' in b) return b.error;
      const { ids, notSales, undo } = b.data;
      const removal = bookingRemoval({
        db: await control.openOrgDb(orgId),
        orgId,
        calendars,
        changed: (id, change) =>
          void onBookingChange?.(orgId, id, change).catch((error: unknown) => console.error(`[BOOKING] ${change} handling failed for ${id}: ${error instanceof Error ? error.message : String(error)}`)),
      });
      try {
        const done = undo ? await removal.restore(ids) : await removal.remove(ids, notSales ? 'not_sales' : 'removed');
        return done ? json({ ok: true }) : json({ error: 'not_found' }, 404);
      } catch (error) {
        // The calendar service did not answer.
        console.warn(`[BOOKING] calls not ${undo ? 'restored' : 'removed'}: ${error instanceof Error ? error.message : String(error)}`);
        return json({ error: 'calendar_failed' }, 502);
      }
    },

    async recallWebhook(request) {
      const payload = await request.text();
      const headers = Object.fromEntries(request.headers);
      if (!recallWebhookSecret || !verifyRecallWebhook(recallWebhookSecret, headers, payload)) return json({ error: 'unauthorized' }, 401);
      let event: { event?: string; data?: { calendar_id?: string; last_updated_ts?: string } };
      try {
        event = JSON.parse(payload);
      } catch {
        return json({ error: 'invalid' }, 400);
      }
      if (isAfterCallEvent(event.event)) {
        if (!afterCall) return json({ ok: true });
        // Answer at once: Recall retries a webhook that waits too long.
        void afterCall.handle(event as RecallArtifactEvent).catch((error: unknown) => {
          console.error(`[AFTER-CALL] ${event.event} failed: ${error instanceof Error ? error.message : String(error)}`);
        });
        return json({ ok: true }, 202);
      }
      const calendarId = event.data?.calendar_id;
      if (!calendars || !calendarId || (event.event !== 'calendar.sync_events' && event.event !== 'calendar.update')) return json({ ok: true });
      // Answer at once; the sync reads Recall and may schedule many bots.
      void (async () => {
        const orgId = await calendars.orgOf(calendarId);
        if (!orgId) return;
        if (event.event === 'calendar.update') await calendars.updated(orgId, calendarId);
        else await calendars.sync(orgId, calendarId, event.data?.last_updated_ts);
      })().catch((error: unknown) => {
        console.error(`[CALENDAR] ${event.event} failed for ${calendarId}: ${error instanceof Error ? error.message : String(error)}`);
      });
      return json({ ok: true }, 202);
    },
  };
}

const open = { requiresAuth: false } as const;

/**
 * The handlers as Mastra routes. Each route checks its own credential.
 * GET /health is Mastra's own: it answers 200 `{ "success": true }` and a
 * custom route on the same path never runs.
 */
export function apiRoutes(handlers: Handlers, meterFor?: (orgId: string) => ModelMeter) {
  return meterRoutes(meterFor, [
    registerApiRoute('/api/auth/*', { method: 'ALL', ...open, handler: (c) => handlers.auth(c.req.raw) }),
    registerApiRoute('/orgs/:orgId/library', {
      method: 'GET',
      ...open,
      handler: (c) => handlers.library(c.req.raw, c.req.param('orgId'), 'templates'),
    }),
    ...(['playbooks', 'services'] as const).flatMap((kind) => [
      registerApiRoute(`/orgs/:orgId/${kind}`, {
        method: 'ALL',
        ...open,
        handler: (c) => handlers.library(c.req.raw, c.req.param('orgId'), kind),
      }),
      registerApiRoute(`/orgs/:orgId/${kind}/:itemId`, {
        method: 'ALL',
        ...open,
        handler: (c) => handlers.library(c.req.raw, c.req.param('orgId'), kind, c.req.param('itemId')),
      }),
    ]),
    registerApiRoute('/orgs/:orgId/company', {
      method: 'ALL',
      ...open,
      handler: (c) => handlers.company(c.req.raw, c.req.param('orgId')),
    }),
    registerApiRoute('/orgs/:orgId/calendars', {
      method: 'GET',
      ...open,
      handler: (c) => handlers.calendars(c.req.raw, c.req.param('orgId')),
    }),
    registerApiRoute('/orgs/:orgId/calendars/connect', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.calendars(c.req.raw, c.req.param('orgId'), undefined, 'connect'),
    }),
    registerApiRoute('/orgs/:orgId/calendars/:calendarId', {
      method: 'DELETE',
      ...open,
      handler: (c) => handlers.calendars(c.req.raw, c.req.param('orgId'), c.req.param('calendarId')),
    }),
    registerApiRoute('/orgs/:orgId/calendars/:calendarId/events', {
      method: 'GET',
      ...open,
      handler: (c) => handlers.calendars(c.req.raw, c.req.param('orgId'), c.req.param('calendarId'), 'events'),
    }),
    ...(['POST', 'DELETE'] as const).map((method) =>
      registerApiRoute('/orgs/:orgId/calendars/:calendarId/events/:eventId/skip', {
        method,
        ...open,
        handler: (c) => handlers.calendars(c.req.raw, c.req.param('orgId'), c.req.param('calendarId'), 'skip', c.req.param('eventId')),
      }),
    ),
    registerApiRoute('/orgs/:orgId/calendars/:calendarId/events/:eventId/sales', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.calendars(c.req.raw, c.req.param('orgId'), c.req.param('calendarId'), 'sales', c.req.param('eventId')),
    }),
    registerApiRoute(CALENDAR_CALLBACK_PATH, { method: 'GET', ...open, handler: (c) => handlers.calendarCallback(c.req.raw) }),
    registerApiRoute('/recall/calendar', { method: 'POST', ...open, handler: (c) => handlers.recallWebhook(c.req.raw) }),
    ...(['draft', 'approve'] as const).map((action) =>
      registerApiRoute(`/orgs/:orgId/company/${action}`, {
        method: 'POST',
        ...open,
        handler: (c) => handlers.company(c.req.raw, c.req.param('orgId'), action),
      }),
    ),
    registerApiRoute('/orgs/:orgId/company/look', { method: 'ALL', ...open, handler: (c) => handlers.company(c.req.raw, c.req.param('orgId'), 'look') }),
    registerApiRoute('/orgs/:orgId/company/look/read', { method: 'POST', ...open, handler: (c) => handlers.company(c.req.raw, c.req.param('orgId'), 'read-look') }),
    registerApiRoute('/orgs/:orgId/calls/:callId/transcript', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.transcript(c.req.raw, c.req.param('orgId'), c.req.param('callId')),
    }),
    ...([
      ['live', 'GET', 'view'],
      ['live/stream', 'GET', 'stream'],
      ['math', 'POST', 'math'],
      ['better', 'POST', 'better'],
    ] as const).map(([path, method, action]: readonly [string, 'GET' | 'POST', LiveAction]) =>
      registerApiRoute(`/orgs/:orgId/calls/:callId/${path}`, {
        method,
        ...open,
        handler: (c) => handlers.call(c.req.raw, c.req.param('orgId'), c.req.param('callId'), action),
      }),
    ),
    ...([false, true] as const).map((stream) =>
      registerApiRoute(`/orgs/:orgId/calls/:callId/screen${stream ? '/stream' : ''}`, {
        method: 'GET',
        ...open,
        handler: (c) => handlers.screen(c.req.raw, c.req.param('orgId'), c.req.param('callId'), stream),
      }),
    ),
    registerApiRoute('/orgs/:orgId/follow-ups/:bookingId', {
      method: 'ALL',
      ...open,
      handler: (c) => handlers.followUp(c.req.raw, c.req.param('orgId'), c.req.param('bookingId')),
    }),
    ...(['draft', 'publish', 'email', 'paid', 'unpaid'] as const).map((action: FollowUpAction) =>
      registerApiRoute(`/orgs/:orgId/follow-ups/:bookingId/${action}`, {
        method: 'POST',
        ...open,
        handler: (c) => handlers.followUp(c.req.raw, c.req.param('orgId'), c.req.param('bookingId'), action),
      }),
    ),
    registerApiRoute('/follow-up/:orgId/:bookingId', {
      method: 'GET',
      ...open,
      handler: (c) => handlers.followUpPublic(c.req.raw, c.req.param('orgId'), c.req.param('bookingId'), false),
    }),
    registerApiRoute('/follow-up/:orgId/:bookingId/accept', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.followUpPublic(c.req.raw, c.req.param('orgId'), c.req.param('bookingId'), true),
    }),
    registerApiRoute('/orgs/:orgId/bookings/:bookingId/report', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.rerunReport(c.req.raw, c.req.param('orgId'), c.req.param('bookingId')),
    }),
    registerApiRoute('/orgs/:orgId/bookings/:bookingId/notes', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.typedNotes(c.req.raw, c.req.param('orgId'), c.req.param('bookingId')),
    }),
    registerApiRoute('/orgs/:orgId/bookings/:bookingId/bot', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.addBot(c.req.raw, c.req.param('orgId'), c.req.param('bookingId')),
    }),
    registerApiRoute('/orgs/:orgId/bookings/:bookingId/practice', {
      method: 'ALL',
      ...open,
      handler: (c) => handlers.practice(c.req.raw, c.req.param('orgId'), c.req.param('bookingId')),
    }),
    registerApiRoute('/orgs/:orgId/bookings/:bookingId/call-review', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.rerunCallReview(c.req.raw, c.req.param('orgId'), c.req.param('bookingId')),
    }),
    registerApiRoute('/orgs/:orgId/bookings/:bookingId/recording', {
      method: 'ALL',
      ...open,
      handler: (c) => handlers.callRecording(c.req.raw, c.req.param('orgId'), c.req.param('bookingId')),
    }),
    registerApiRoute('/orgs/:orgId/practice', { method: 'ALL', ...open, handler: (c) => handlers.practiceIndustry(c.req.raw, c.req.param('orgId')) }),
    registerApiRoute('/orgs/:orgId/practice/:practiceId/audio', {
      method: 'ALL',
      ...open,
      handler: (c) => handlers.practiceAudio(c.req.raw, c.req.param('orgId'), c.req.param('practiceId')),
    }),
    registerApiRoute('/orgs/:orgId/practice/:practiceId/review', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.rerunPracticeReview(c.req.raw, c.req.param('orgId'), c.req.param('practiceId')),
    }),
    registerApiRoute(PRACTICE_VOICE_PATHS.begin, { method: 'POST', ...open, handler: (c) => handlers.beginPractice(c.req.raw) }),
    registerApiRoute(PRACTICE_VOICE_PATHS.finish, { method: 'POST', ...open, handler: (c) => handlers.finishPractice(c.req.raw) }),
    registerApiRoute('/orgs/:orgId/notices', { method: 'GET', ...open, handler: (c) => handlers.notices(c.req.raw, c.req.param('orgId')) }),
    registerApiRoute('/orgs/:orgId/notice-channels', { method: 'GET', ...open, handler: (c) => handlers.noticeChannels(c.req.raw, c.req.param('orgId')) }),
    registerApiRoute('/orgs/:orgId/notice-channels/:platform', {
      method: 'DELETE',
      ...open,
      handler: (c) => handlers.noticeChannels(c.req.raw, c.req.param('orgId'), c.req.param('platform')),
    }),
    registerApiRoute('/orgs/:orgId/notice-channels/:platform/connect', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.noticeChannels(c.req.raw, c.req.param('orgId'), c.req.param('platform'), 'connect'),
    }),
    registerApiRoute('/orgs/:orgId/usage', { method: 'GET', ...open, handler: (c) => handlers.usage(c.req.raw, c.req.param('orgId')) }),
    registerApiRoute(SLACK_CALLBACK_PATH, { method: 'GET', ...open, handler: (c) => handlers.noticeCallback(c.req.raw, 'slack') }),
    registerApiRoute(DISCORD_CALLBACK_PATH, { method: 'GET', ...open, handler: (c) => handlers.noticeCallback(c.req.raw, 'discord') }),
    ...(['teams', 'telegram'] as const).map((platform) =>
      registerApiRoute(`/notices/${platform}/webhook`, { method: 'POST', ...open, handler: (c) => handlers.noticeWebhook(c.req.raw, platform) }),
    ),
    registerApiRoute('/orgs/:orgId/bookings/remove', { method: 'POST', ...open, handler: (c) => handlers.removeBookings(c.req.raw, c.req.param('orgId')) }),
    ...(['GET', 'POST'] as const).map((method) => registerApiRoute('/company/research', { method, ...open, handler: (c) => handlers.companyResearch(c.req.raw) })),
    registerApiRoute('/orgs/:orgId/company/audit-fee', { method: 'ALL', ...open, handler: (c) => handlers.company(c.req.raw, c.req.param('orgId'), 'audit-fee') }),
    registerApiRoute('/orgs/:orgId/company/keeps', { method: 'ALL', ...open, handler: (c) => handlers.company(c.req.raw, c.req.param('orgId'), 'keeps') }),
    registerApiRoute('/orgs/:orgId/company/past-work', { method: 'ALL', ...open, handler: (c) => handlers.company(c.req.raw, c.req.param('orgId'), 'past-work') }),
    registerApiRoute('/orgs/:orgId/company/opening', { method: 'ALL', ...open, handler: (c) => handlers.company(c.req.raw, c.req.param('orgId'), 'opening') }),
    registerApiRoute('/orgs/:orgId/audits/:bookingId', { method: 'ALL', ...open, handler: (c) => handlers.audit(c.req.raw, c.req.param('orgId'), c.req.param('bookingId')) }),
    ...(['make', 'publish'] as const).map((action: AuditAction) =>
      registerApiRoute(`/orgs/:orgId/audits/:bookingId/${action}`, { method: 'POST', ...open, handler: (c) => handlers.audit(c.req.raw, c.req.param('orgId'), c.req.param('bookingId'), action) }),
    ),
    registerApiRoute('/audit/:orgId/:bookingId', { method: 'GET', ...open, handler: (c) => handlers.auditPublic(c.req.raw, c.req.param('orgId'), c.req.param('bookingId')) }),
    registerApiRoute(CALENDAR_FINISH_PATH, { method: 'POST', ...open, handler: (c) => handlers.calendarFinish(c.req.raw) }),
    ...(['slack', 'discord'] as const).map((platform) =>
      registerApiRoute(noticeFinishPath(platform), { method: 'POST', ...open, handler: (c) => handlers.noticeFinish(c.req.raw, platform) }),
    ),
    registerApiRoute('/orgs/:orgId/bookings/:bookingId/audio', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.callAudio(c.req.raw, c.req.param('orgId'), c.req.param('bookingId')),
    }),
    registerApiRoute('/orgs/:orgId/recordings', { method: 'POST', ...open, handler: (c) => handlers.startRecording(c.req.raw, c.req.param('orgId')) }),
    registerApiRoute('/orgs/:orgId/bookings/:bookingId/record-by', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.recordBy(c.req.raw, c.req.param('orgId'), c.req.param('bookingId')),
    }),
    registerApiRoute('/orgs/:orgId/bookings/:bookingId/move-recording', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.moveRecording(c.req.raw, c.req.param('orgId'), c.req.param('bookingId')),
    }),
    registerApiRoute('/orgs/:orgId/recordings/:recordingId/name', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.nameRecording(c.req.raw, c.req.param('orgId'), c.req.param('recordingId')),
    }),
    registerApiRoute('/orgs/:orgId/recordings/:recordingId/check', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.checkRecording(c.req.raw, c.req.param('orgId'), c.req.param('recordingId')),
    }),
  ]);
}

type Route = ReturnType<typeof registerApiRoute>;

/**
 * A company's routes run their model calls (and the work they start, such as a
 * live call's extraction) inside that company's token meter.
 */
function meterRoutes(meterFor: ((orgId: string) => ModelMeter) | undefined, routes: Route[]): Route[] {
  if (!meterFor) return routes;
  return routes.map((r) => {
    if (!r.path.includes(':orgId') || !('handler' in r) || !r.handler) return r;
    const handler = r.handler;
    const metered: typeof handler = (c, next) => withModelMeter(meterFor(c.req.param('orgId') ?? ''), () => handler(c, next));
    return Object.assign(r, { handler: metered });
  });
}

/** Mastra's own routes move to /mastra, because it reserves its prefix and Better Auth keeps its default /api/auth. */
export const MASTRA_API_PREFIX = '/mastra';

export interface MastraOptions {
  port?: number;
  host?: string;
  /** Workflow snapshots, so runs a restart cut short are restarted on boot. Default: in memory. */
  storage?: MastraCompositeStore;
  /** The booking workflow; without it, bookings are stored and nothing more. */
  bookingWorkflow?: ReturnType<typeof createBookingWorkflow>;
  /** The report research workflow. Default: the fixed steps on the Firecrawl API. */
  reportResearchWorkflow?: ReturnType<typeof createReportResearchWorkflow>;
  /** Notes after the call; without it, finished recordings get no notes. */
  afterCallWorkflow?: ReturnType<typeof createAfterCallWorkflow>;
  /** The daily look for notices that are due; without it, none are sent. */
  dailyWorkflow?: ReturnType<typeof createDailyWorkflow>;
  /** Meters each company's model calls on its routes (monthly token cap). */
  meterFor?: (orgId: string) => ModelMeter;
}

/** Mastra's own routes stay open only under `mastra dev`, which sets this, so Studio works on a developer's machine. */
const inDevelopment = () => process.env.MASTRA_DEV === 'true' && process.env.NODE_ENV !== 'production';

/**
 * Answers 404 to every address that is not under one of the app's own routes.
 * Mastra serves its agents, workflow runs and storage with no sign-in, and a
 * release can add more, so what is served is listed here and not what is refused.
 */
function onlyOwnRoutes(routes: Route[]): Middleware {
  const root = (path: string) => path.split('/')[1] ?? '';
  const own = new Set(['health', ...routes.map((r) => root(r.path))]);
  return {
    // Without a path, Mastra runs a middleware on /api/* only.
    path: '*',
    handler: async (c, next) => (own.has(root(c.req.path)) ? next() : json({ error: 'not_found' }, 404)),
  };
}

/**
 * The server's Mastra instance: the routes, the agents, the report research, the
 * booking workflow and the notes after a call.
 */
export function createMastra(handlers: Handlers, options: MastraOptions = {}): Mastra {
  const routes = apiRoutes(handlers, options.meterFor);
  const mastra = new Mastra({
    storage: options.storage ?? new InMemoryStore(),
    agents: { reportProblems: problemsAgent, reportChecklist: checklistAgent, companyProfile: companyAgent, liveCall: liveCallAgent, followUpPage: followUpAgent, followUpEmail: followUpEmailAgent, laterEmail: laterEmailAgent, callNotes: callNotesAgent, practiceReview: practiceReviewAgent, callReview: callReviewAgent },
    workflows: {
      reportResearch: options.reportResearchWorkflow ?? createReportResearchWorkflow(),
      ...(options.bookingWorkflow && { booking: options.bookingWorkflow }),
      ...(options.afterCallWorkflow && { afterCall: options.afterCallWorkflow }),
      ...(options.dailyWorkflow && { daily: options.dailyWorkflow }),
    },
    server: { port: options.port, host: options.host, apiPrefix: MASTRA_API_PREFIX, apiRoutes: routes },
  });
  // Set here and not in `server.middleware`, which runs after some of Mastra's routes are already in place.
  if (!inDevelopment()) mastra.setServerMiddleware([onlyOwnRoutes(routes)]);
  return mastra;
}
