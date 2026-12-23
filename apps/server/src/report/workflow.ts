import { randomUUID } from 'node:crypto';

import type { Mastra } from '@mastra/core';
import { createStep, createWorkflow } from '@mastra/core/workflows';
import type { Crm } from '@prepwon/crm';
import { type ControlDb, lastCallFor } from '@prepwon/db';
import { matchIndustry, type ReportStep, withoutAnswered } from '@prepwon/domain';
import type { RecallClient } from '@prepwon/meetings';
import { withModelMeter } from '@prepwon/models';
import { z } from 'zod';

import { bookingBot } from '../bookings/bot.ts';
import { buildReport, type FindPlaybook, type Report } from './build.ts';
import type { ReportResearch } from './checklist.ts';
import { changesSince, endBrokenRun, failedReason, keepsEarlier, markStep, type ReportRun, RESEARCH_FAILED, savedReport } from './keep.ts';
import { reportFields, reportNote } from './note.ts';
import { type Problem, problemsPrompt, problemsSchema, verifyProblems } from './problems.ts';
import { type Research, runReportResearch } from './research.ts';
import { isCapReached, type UsageMeter } from '../usage/caps.ts';

export type { Research } from './research.ts';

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
  /** Monthly caps: research runs, model tokens and new bots. */
  usage?: UsageMeter;
  now?: () => Date;
}

const Booking = z.object({
  orgId: z.string(),
  bookingId: z.string(),
  orgName: z.string(),
  prospect: z.object({ name: z.string(), email: z.string(), website: z.string() }),
  meetingUrl: z.string(),
  startAt: z.string(),
});
const Researched = Booking.extend({
  research: z.custom<ReportResearch>().nullable(),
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

/** The industry the research found, or null. */
const industryIn = (r: ReportResearch | null) => (r?.enrichments.industry ? String(r.enrichments.industry.value) : null);

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * One booking, start to finish: research the business and its industry, list
 * the likely problems to confirm, build the pre-call report in code and save
 * it, then schedule the meeting bot. A failed research or problems step still
 * saves the report, marked incomplete with a note; the bot is scheduled either way.
 */
export function createBookingWorkflow(deps: BookingDeps) {
  const research = deps.research ?? runReportResearch;
  const now = deps.now ?? (() => new Date());
  /** Model calls made for this company count against its monthly tokens. */
  const metered = <T>(orgId: string, fn: () => Promise<T>) => (deps.usage ? withModelMeter(deps.usage.model(orgId), fn) : fn());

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
      // A guest who booked with a personal email gave no business website: the report asks for it on the call.
      if (!inputData.prospect.website) {
        return { ...inputData, research: null, notes: ['No business website yet: the guest booked with a personal email, so ask for it on the call.'] };
      }
      const cap = await deps.usage?.check(inputData.orgId, 'research_runs');
      if (cap) return { ...inputData, research: null, notes: [cap.message] };
      await deps.usage?.add(inputData.orgId, 'research_runs', 1);
      // A run that has a report to replace reads every page again.
      const db = await deps.control.openOrgDb(inputData.orgId);
      const fresh = !!(await savedReport(db, inputData.bookingId))?.content;
      // Progress only informs, so a failed write never stops the research.
      const onStep = (step: ReportStep) => void markStep(db, inputData.bookingId, step).catch((error: unknown) => console.warn(`[BOOKING] progress not saved: ${errorText(error)}`));
      try {
        const output = await metered(inputData.orgId, () => research(mastra, { website: inputData.prospect.website, fresh }, `${runId}-research`, onStep));
        return { ...inputData, research: output, notes: [] };
      } catch (error) {
        console.warn(`[BOOKING] research failed for ${inputData.bookingId}: ${errorText(error)}`);
        if (isCapReached(error)) return { ...inputData, research: null, notes: [error.message] };
        return { ...inputData, research: null, notes: [RESEARCH_FAILED] };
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
      await markStep(await deps.control.openOrgDb(inputData.orgId), inputData.bookingId, 'problems');
      const usual = matchIndustry(industryIn(r))?.talk.problems ?? [];
      try {
        const res = await metered(inputData.orgId, () =>
          mastra.getAgent('reportProblems').generate(problemsPrompt(r.company, r.enrichments, usual), {
            structuredOutput: { schema: problemsSchema },
          }),
        );
        return { ...inputData, problems: verifyProblems(problemsSchema.parse(res.object), r.enrichments, usual), problemsFailed: false };
      } catch (error) {
        console.warn(`[BOOKING] problems failed for ${inputData.bookingId}: ${errorText(error)}`);
        const why = isCapReached(error) ? error.message : 'The likely problems could not be listed this time.';
        return { ...inputData, problems: [], problemsFailed: true, notes: [...inputData.notes, why] };
      }
    },
  });

  const save = createStep({
    id: 'save-report',
    retries: 2,
    inputSchema: WithProblems,
    outputSchema: Saved,
    execute: async ({ inputData, runId }) => {
      const { research: r, problems, problemsFailed, notes, ...booking } = inputData;
      const industry = industryIn(r);
      const siteText = r?.siteText ?? '';
      const { playbook, services } = await deps.findPlaybook(booking.orgId, industry, { siteText });
      const report: Report = buildReport({ prospect: booking.prospect, research: r, problems, playbook, services, industry: matchIndustry(industry, siteText), notes });
      const status: 'ready' | 'incomplete' = r && !problemsFailed ? 'ready' : 'incomplete';
      const db = await deps.control.openOrgDb(booking.orgId);
      // A run that found less than the saved report leaves it in place and says why.
      const earlier = await savedReport(db, booking.bookingId);
      const kept = earlier && keepsEarlier(earlier.content, report, problemsFailed) ? earlier : null;
      const changes = kept ? null : changesSince(earlier?.content, report, now());
      const run: ReportRun | null = kept ? { failed: failedReason(report) } : changes && { changes };
      const saved = kept ? { status: kept.status, content: kept.content } : { status, content: report };
      const at = now().toISOString();
      // A run that found something is kept, to go back to, and is the one in use. One id per run, so a repeated step saves it once.
      const versionId = !kept && report.facts.length > 0 ? runId : null;
      const update = {
        sql: `UPDATE reports SET status = ?, content = ?, run = ?, updated_at = ?, version_id = coalesce(?, version_id) WHERE booking_id = ? RETURNING id`,
        args: [saved.status, JSON.stringify(saved.content), run && JSON.stringify(run), at, versionId, booking.bookingId],
      };
      const keep = {
        sql: 'INSERT INTO report_versions (id, booking_id, status, content, made_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
        args: [versionId, booking.bookingId, status, JSON.stringify(report), at],
      };
      const done = await db.batch(versionId ? [update, keep] : [update], 'write');
      const { rows } = done[0]!;
      return { ...booking, reportId: String(rows[0]!.id), status: saved.status };
    },
  });

  const scheduleBot = createStep({
    id: 'schedule-bot',
    inputSchema: Saved,
    outputSchema: Scheduled,
    execute: async ({ inputData }) => {
      const { callId, status } = await bookingBot(deps).first(inputData.orgId, inputData.bookingId);
      return { ...inputData, callId, callStatus: status };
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
        const last = await lastCallFor(db, bookingId);
        const saved = JSON.parse(String(rows[0]!.content)) as Report;
        const report = last ? withoutAnswered(saved, last) : saved;
        const contactId = await crm.ensureContact(inputData.prospect.email, inputData.prospect.name, report.company.name ?? report.company.domain ?? undefined);
        const fields = Object.fromEntries(Object.entries(reportFields(report, reportStatus)).filter(([, v]) => v));
        await crm.writeOwnFields(contactId, fields);
        await crm.addNote(contactId, { ...reportNote(report, inputData.startAt, last), kind: 'note' });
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
 * marked incomplete with a note, or the earlier report comes back, and the
 * failure is thrown for the caller to log.
 */
export async function runBooking(mastra: Mastra, control: ControlDb, orgId: string, bookingId: string) {
  const run = await mastra.getWorkflow('booking').createRun({ resourceId: orgId });
  const result = await run.start({ inputData: { orgId, bookingId } });
  if (result.status === 'success') return result.result as z.infer<typeof Done>;
  await endBrokenRun(await control.openOrgDb(orgId), bookingId);
  throw new Error(`Booking workflow ${result.status}: ${result.status === 'failed' ? errorText(result.error) : ''}`);
}
