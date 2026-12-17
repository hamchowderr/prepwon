import { createHash, randomBytes, randomUUID } from 'node:crypto';

import type { Mastra } from '@mastra/core';
import { createStep, createWorkflow } from '@mastra/core/workflows';
import type { Crm } from '@prepwon/crm';
import type { ControlDb } from '@prepwon/db';
import { meetingPlatform, type RecallClient, sameMeeting } from '@prepwon/meetings';
import type { EnrichRowInputType, EnrichRowOutputType } from '@prepwon/research';
import { z } from 'zod';

import { buildReport, type FindPlaybook, type Report } from './build.ts';
import { reportFields, reportNote } from './note.ts';
import { REPORT_FIELDS, REPORT_PLAN } from './plan.ts';
import { type Problem, problemsPrompt, problemsSchema, verifyProblems } from './problems.ts';

/**
 * Runs the research for one business. `runId` is fixed per booking run, so a
 * restarted booking step reuses research that already finished.
 */
export type Research = (mastra: Mastra, input: EnrichRowInputType, runId: string) => Promise<EnrichRowOutputType>;

export const runEnrichRow: Research = async (mastra, input, runId) => {
  const workflow = mastra.getWorkflow('enrichRow');
  const earlier = await workflow.getWorkflowRunById(runId, { fields: ['result'] });
  if (earlier?.status === 'success' && earlier.result) return earlier.result as EnrichRowOutputType;
  const run = await workflow.createRun({ runId, resourceId: input.sessionId });
  const result = await run.start({ inputData: input });
  if (result.status !== 'success') throw new Error(`Research ${result.status}`);
  return result.result as EnrichRowOutputType;
};

export interface BookingDeps {
  control: ControlDb;
  /** Null when no Recall key is set: the report is still made, with no bot. */
  recall: RecallClient | null;
  /** The server's public URL, for the bot's transcript webhook. */
  publicUrl: string;
  findPlaybook: FindPlaybook;
  /** The org's connected CRM, or null; the report goes there as a note and Prepwon's own fields. */
  crmFor?: (orgId: string) => Promise<Crm | null>;
  research?: Research;
  now?: () => Date;
}

/**
 * Who to research: the booking email when it is at the website's domain,
 * otherwise an address at the website's domain, because research starts from
 * an email's domain and a personal address (gmail.com) names no business.
 */
export function researchEmail(email: string, website: string): string {
  const site = new URL(website).hostname.replace(/^www\./, '').toLowerCase();
  const domain = email.split('@')[1]?.toLowerCase() ?? '';
  return domain === site || domain.endsWith(`.${site}`) ? email : `contact@${site}`;
}

/** The bot joins two minutes early, or now when the call starts sooner. */
export function botJoinAt(startAt: Date, now: Date): Date {
  const early = new Date(startAt.getTime() - 2 * 60_000);
  return early > now ? early : now;
}

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

const Booking = z.object({
  orgId: z.string(),
  bookingId: z.string(),
  orgName: z.string(),
  prospect: z.object({ name: z.string(), email: z.string(), website: z.string() }),
  meetingUrl: z.string(),
  startAt: z.string(),
});
const Researched = Booking.extend({
  research: z.custom<EnrichRowOutputType>().nullable(),
  notes: z.array(z.string()),
});
const WithProblems = Researched.extend({ problems: z.custom<Problem[]>(), problemsFailed: z.boolean() });
const Saved = Booking.extend({ reportId: z.string(), status: z.enum(['ready', 'incomplete']) });
const CallStatus = z.enum(['pending', 'scheduled', 'no_bot', 'failed']);
const Scheduled = Saved.extend({ callId: z.string(), callStatus: CallStatus });
const Done = z.object({
  bookingId: z.string(),
  reportId: z.string(),
  reportStatus: z.enum(['ready', 'incomplete']),
  callId: z.string(),
  callStatus: CallStatus,
  /** none: the org has no CRM connected. */
  crmStatus: z.enum(['none', 'pending', 'done', 'failed']),
});

export const BookingWorkflowInput = z.object({ orgId: z.string(), bookingId: z.string() });

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * One booking, start to finish: research the business and its industry, list
 * the likely problems to confirm, build the pre-call report in code and save
 * it, then schedule the meeting bot. A failed research or problems step still
 * saves the report, marked incomplete with a note; the bot is scheduled either way.
 */
export function createBookingWorkflow(deps: BookingDeps) {
  const research = deps.research ?? runEnrichRow;
  const now = deps.now ?? (() => new Date());

  const load = createStep({
    id: 'load-booking',
    retries: 2,
    inputSchema: BookingWorkflowInput,
    outputSchema: Booking,
    execute: async ({ inputData: { orgId, bookingId } }) => {
      const org = await deps.control.getOrg(orgId);
      if (!org) throw new Error(`No organisation ${orgId}.`);
      const db = await deps.control.openOrgDb(orgId);
      const { rows } = await db.execute({ sql: 'SELECT payload, meeting_url, starts_at FROM bookings WHERE id = ?', args: [bookingId] });
      const row = rows[0];
      if (!row) throw new Error(`No booking ${bookingId}.`);
      const payload = JSON.parse(String(row.payload)) as { prospectName: string; prospectEmail: string; website: string };
      const at = now().toISOString();
      await db.execute({
        sql: `INSERT INTO reports (id, booking_id, status, created_at, updated_at) VALUES (?, ?, 'researching', ?, ?)
              ON CONFLICT (booking_id) DO NOTHING`,
        args: [randomUUID(), bookingId, at, at],
      });
      return {
        orgId,
        bookingId,
        orgName: org.name,
        prospect: { name: payload.prospectName, email: payload.prospectEmail, website: payload.website },
        meetingUrl: String(row.meeting_url),
        startAt: String(row.starts_at),
      };
    },
  });

  const researchStep = createStep({
    id: 'research',
    inputSchema: Booking,
    outputSchema: Researched,
    execute: async ({ inputData, mastra, runId }) => {
      try {
        const output = await research(mastra, {
          sessionId: `booking-${inputData.bookingId}`,
          rowIndex: 0,
          email: researchEmail(inputData.prospect.email, inputData.prospect.website),
          plan: REPORT_PLAN,
          fields: REPORT_FIELDS,
        }, `${runId}-research`);
        return { ...inputData, research: output, notes: [] };
      } catch (error) {
        console.warn(`[BOOKING] research failed for ${inputData.bookingId}: ${errorText(error)}`);
        return { ...inputData, research: null, notes: ['The research did not finish, so this report has no findings yet.'] };
      }
    },
  });

  const problemsStep = createStep({
    id: 'find-problems',
    inputSchema: Researched,
    outputSchema: WithProblems,
    execute: async ({ inputData, mastra }) => {
      const r = inputData.research;
      if (!r || Object.keys(r.enrichments).length === 0) return { ...inputData, problems: [], problemsFailed: false };
      try {
        const res = await mastra.getAgent('reportProblems').generate(problemsPrompt(r.company, r.enrichments), {
          structuredOutput: { schema: problemsSchema },
        });
        return { ...inputData, problems: verifyProblems(problemsSchema.parse(res.object), r.enrichments), problemsFailed: false };
      } catch (error) {
        console.warn(`[BOOKING] problems failed for ${inputData.bookingId}: ${errorText(error)}`);
        return { ...inputData, problems: [], problemsFailed: true, notes: [...inputData.notes, 'The likely problems could not be listed this time.'] };
      }
    },
  });

  const save = createStep({
    id: 'save-report',
    retries: 2,
    inputSchema: WithProblems,
    outputSchema: Saved,
    execute: async ({ inputData }) => {
      const { research: r, problems, problemsFailed, notes, ...booking } = inputData;
      const industry = r?.enrichments.industry ? String(r.enrichments.industry.value) : null;
      const { playbook, services } = await deps.findPlaybook(booking.orgId, industry);
      const report: Report = buildReport({ prospect: booking.prospect, research: r, problems, playbook, services, notes });
      const status: 'ready' | 'incomplete' = r && !problemsFailed ? 'ready' : 'incomplete';
      const db = await deps.control.openOrgDb(booking.orgId);
      const { rows } = await db.execute({
        sql: `UPDATE reports SET status = ?, content = ?, updated_at = ? WHERE booking_id = ? RETURNING id`,
        args: [status, JSON.stringify(report), now().toISOString(), booking.bookingId],
      });
      return { ...booking, reportId: String(rows[0]!.id), status };
    },
  });

  const scheduleBot = createStep({
    id: 'schedule-bot',
    inputSchema: Saved,
    outputSchema: Scheduled,
    execute: async ({ inputData }) => {
      const db = await deps.control.openOrgDb(inputData.orgId);
      const done = (callId: string, callStatus: z.infer<typeof CallStatus>) => ({ ...inputData, callId, callStatus });
      // Claim the booking's one call row before calling Recall. A re-run, or a
      // second run at the same time, finds the row taken and books no second bot.
      // A row left 'pending' by a crash mid-call is never retried, because the
      // bot may exist.
      const claimed = await db.execute({
        sql: `INSERT INTO calls (id, booking_id, status, created_at) VALUES (?, ?, 'pending', ?)
              ON CONFLICT (booking_id) DO NOTHING RETURNING id`,
        args: [randomUUID(), inputData.bookingId, now().toISOString()],
      });
      if (!claimed.rows[0]) {
        const { rows } = await db.execute({ sql: 'SELECT id, status FROM calls WHERE booking_id = ?', args: [inputData.bookingId] });
        return done(String(rows[0]!.id), rows[0]!.status as z.infer<typeof CallStatus>);
      }

      const callId = String(claimed.rows[0].id);
      const record = (status: string, fields: { botId?: string; joinAt?: string; hookSecret?: string; note?: string }) =>
        db.execute({
          sql: 'UPDATE calls SET status = ?, bot_id = ?, join_at = ?, hook_secret = ?, note = ? WHERE id = ?',
          args: [status, fields.botId ?? null, fields.joinAt ?? null, fields.hookSecret ?? null, fields.note ?? null, callId],
        });

      if (!deps.recall) {
        await record('no_bot', { note: 'Meeting bots are not set up on this server.' });
        return done(callId, 'no_bot');
      }
      if (!meetingPlatform(inputData.meetingUrl)) {
        await record('no_bot', { note: 'The meeting link is not a Zoom, Google Meet or Teams link.' });
        return done(callId, 'no_bot');
      }
      // The rep's calendar may have given this meeting a bot already: share it, never send two.
      const at = Date.parse(inputData.startAt);
      const { rows: calendarBots } = await db.execute({
        sql: "SELECT bot_id, meeting_url, starts_at FROM calendar_bots WHERE status = 'scheduled' AND starts_at BETWEEN ? AND ?",
        args: [new Date(at - 120_000).toISOString(), new Date(at + 120_000).toISOString()],
      });
      const shared = calendarBots.find((r) => sameMeeting({ url: String(r.meeting_url), at: Date.parse(String(r.starts_at)) }, { url: inputData.meetingUrl, at }));
      if (shared) {
        await record('scheduled', { botId: String(shared.bot_id), joinAt: new Date(at).toISOString(), note: "The rep's calendar already gave this meeting a bot." });
        return done(callId, 'scheduled');
      }
      const secret = randomBytes(24).toString('base64url');
      const joinAt = botJoinAt(new Date(inputData.startAt), now());
      try {
        const bot = await deps.recall.createBot({
          meetingUrl: inputData.meetingUrl,
          botName: `${inputData.orgName} Notetaker`,
          joinAt,
          transcriptWebhookUrl: `${deps.publicUrl}/orgs/${inputData.orgId}/calls/${callId}/transcript?token=${secret}`,
          metadata: { org: inputData.orgId, call: callId, booking: inputData.bookingId },
        });
        await record('scheduled', { botId: bot.id, joinAt: joinAt.toISOString(), hookSecret: sha256(secret) });
        return done(callId, 'scheduled');
      } catch (error) {
        console.warn(`[BOOKING] bot failed for ${inputData.bookingId}: ${errorText(error)}`);
        await record('failed', { note: 'The meeting bot could not be scheduled.' });
        return done(callId, 'failed');
      }
    },
  });

  const pushCrm = createStep({
    id: 'push-crm',
    inputSchema: Scheduled,
    outputSchema: Done,
    execute: async ({ inputData }) => {
      const { bookingId, reportId, status: reportStatus, callId, callStatus } = inputData;
      const done = (crmStatus: z.infer<typeof Done>['crmStatus']) => ({ bookingId, reportId, reportStatus, callId, callStatus, crmStatus });
      let crm: Crm | null = null;
      try {
        crm = (await deps.crmFor?.(inputData.orgId)) ?? null;
      } catch (error) {
        console.warn(`[BOOKING] CRM lookup failed for ${bookingId}: ${errorText(error)}`);
      }
      if (!crm) return done('none');

      const db = await deps.control.openOrgDb(inputData.orgId);
      const at = now().toISOString();
      // Claim first: a re-run finds the row and never writes a second note.
      const claimed = await db.execute({
        sql: `INSERT INTO crm_syncs (booking_id, status, created_at, updated_at) VALUES (?, 'pending', ?, ?)
              ON CONFLICT (booking_id) DO NOTHING RETURNING booking_id`,
        args: [bookingId, at, at],
      });
      if (!claimed.rows[0]) {
        const { rows } = await db.execute({ sql: 'SELECT status FROM crm_syncs WHERE booking_id = ?', args: [bookingId] });
        return done(rows[0]!.status as 'pending' | 'done' | 'failed');
      }
      const record = (status: 'done' | 'failed', contactId: string | null, note: string | null) =>
        db.execute({ sql: 'UPDATE crm_syncs SET status = ?, contact_id = ?, note = ?, updated_at = ? WHERE booking_id = ?', args: [status, contactId, note, now().toISOString(), bookingId] });
      try {
        const { rows } = await db.execute({ sql: 'SELECT content FROM reports WHERE id = ?', args: [reportId] });
        const report = JSON.parse(String(rows[0]!.content)) as Report;
        const contactId = await crm.ensureContact(inputData.prospect.email, inputData.prospect.name);
        const fields = Object.fromEntries(Object.entries(reportFields(report, reportStatus)).filter(([, v]) => v));
        await crm.writeOwnFields(contactId, fields);
        await crm.addNote(contactId, { ...reportNote(report, inputData.startAt), kind: 'note' });
        await record('done', contactId, null);
        return done('done');
      } catch (error) {
        console.warn(`[BOOKING] CRM push failed for ${bookingId}: ${errorText(error)}`);
        await record('failed', null, 'The report could not be added to the CRM.');
        return done('failed');
      }
    },
  });

  return createWorkflow({ id: 'booking', inputSchema: BookingWorkflowInput, outputSchema: Done })
    .then(load)
    .then(researchStep)
    .then(problemsStep)
    .then(save)
    .then(scheduleBot)
    .then(pushCrm)
    .commit();
}

/**
 * Starts the booking workflow for a stored booking and resolves when it ends.
 * A run that does not succeed leaves no report stuck in 'researching': it is
 * marked incomplete with a note, and the failure is thrown for the caller to log.
 */
export async function runBooking(mastra: Mastra, control: ControlDb, orgId: string, bookingId: string) {
  const run = await mastra.getWorkflow('booking').createRun({ resourceId: orgId });
  const result = await run.start({ inputData: { orgId, bookingId } });
  if (result.status === 'success') return result.result as z.infer<typeof Done>;
  const db = await control.openOrgDb(orgId);
  await db.execute({
    sql: `UPDATE reports SET status = 'incomplete', updated_at = ?,
            content = json_object('version', 1, 'notes', json_array('The report could not be finished. Try the booking again.'))
          WHERE booking_id = ? AND status = 'researching'`,
    args: [new Date().toISOString(), bookingId],
  });
  throw new Error(`Booking workflow ${result.status}: ${result.status === 'failed' ? errorText(result.error) : ''}`);
}
