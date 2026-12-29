import type { Agent } from '@mastra/core/agent';
import type { Mastra } from '@mastra/core';
import { createStep, createWorkflow } from '@mastra/core/workflows';
import type { Crm } from '@prepwon/crm';
import { type ControlDb, endedOpen } from '@prepwon/db';
import { IN_THE_ROOM, type Line, markSides, numberQuestions, type Report, reportQuestions, whoSpoke } from '@prepwon/domain';
import { type RecallClient, spokenLines } from '@prepwon/meetings';
import { z } from 'zod';

import { callParts } from '../desktop/parts.ts';
import { draftFollowUp } from '../followup/draft.ts';
import { followUpStore, type PageFiles } from '../followup/store.ts';
import { type EmailWriterDeps, writeFollowUpEmail } from '../followup/write-email.ts';
import type { Notify } from '../notices/store.ts';
import { callPeople, noNotesText } from './missed.ts';
import { type CallNotes, callNotesNote, writeCallNotes } from './notes.ts';
import { type CallReader, reviewCall } from './review.ts';

export interface AfterCallDeps {
  control: ControlDb;
  /** Reads recordings' transcripts; without it only calls whose words the rep gave can run. */
  recall?: RecallClient;
  notesWriter: Pick<Agent, 'generate'>;
  callReader: CallReader;
  notify: Notify;
  /** Follow-up pages; without them no draft is made. */
  followUpFiles?: PageFiles;
  followUpWriter?: Pick<Agent, 'generate'>;
  /** Writes the email that goes with the page; without it the rep asks for one. */
  followUpEmail?: Omit<EmailWriterDeps, 'control'>;
  crmFor?: (orgId: string) => Promise<Crm | null>;
  now?: () => Date;
}

/** A note Prepwon added to a CRM: `crm` is the CRM's own name for itself. */
export interface SavedCrmNote {
  crm: string;
  contactId: string;
  noteId: string;
}

export const AfterCallInput = z.object({ orgId: z.string(), callId: z.string() });

const Loaded = AfterCallInput.extend({
  bookingId: z.string().nullable(),
  userId: z.string().nullable(),
  transcript: z.string(),
  /** The transcript is what the rep typed, not a recording. */
  typed: z.boolean(),
});
const Written = Loaded.extend({ notes: z.custom<CallNotes>() });
const Drafted = Written.extend({ followUp: z.enum(['drafted', 'kept', 'skipped', 'failed']) });
const Done = AfterCallInput.extend({
  followUp: z.enum(['drafted', 'kept', 'skipped', 'failed']),
  crm: z.enum(['written', 'skipped', 'failed']),
});

type Spoken = ReturnType<typeof spokenLines>[number];

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const parse = <T>(v: unknown): T | null => {
  if (typeof v !== 'string') return null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
};

/** Added to the notice when a call ended with nothing agreed. The email is on the booking's page. */
export const NO_NEXT_STEP = ' No next step was agreed. A short email proposing two times is on the page.';

/** Where the rep reads the notes: the booking's report, else the calls list. */
export const notesLink = (bookingId: string | null) => (bookingId ? `/app/report/${bookingId}` : '/app/calls');

/**
 * After the call: read the transcripts Recall made from the call's recordings, or what
 * the rep typed or pasted when there is none, write the rep's notes, draft the follow-up
 * page from them, add the notes to the connected CRM, check a recorded call the
 * way practice is checked and tell the rep. Each step retries alone; a
 * follow-up, CRM or review failure keeps the notes.
 */
export function createAfterCallWorkflow(deps: AfterCallDeps) {
  const now = deps.now ?? (() => new Date());
  const set = async (orgId: string, callId: string, fields: Record<string, string | null>) => {
    const db = await deps.control.openOrgDb(orgId);
    const keys = Object.keys(fields);
    await db.execute({
      sql: `UPDATE call_notes SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
      args: [...keys.map((k) => fields[k] ?? null), now().toISOString(), callId],
    });
  };

  const nameOf = async (userId: string | null) => {
    const name = userId ? (await deps.control.client.execute({ sql: 'SELECT name FROM auth_user WHERE id = ?', args: [userId] })).rows[0]?.name : null;
    return typeof name === 'string' && name ? name : null;
  };

  const load = createStep({
    id: 'read-transcript',
    inputSchema: AfterCallInput,
    outputSchema: Loaded,
    retries: 3,
    execute: async ({ inputData }) => {
      const { orgId, callId } = inputData;
      const db = await deps.control.openOrgDb(orgId);
      const row = (await db.execute({ sql: 'SELECT * FROM call_notes WHERE id = ?', args: [callId] })).rows[0];
      const who = { orgId, callId, bookingId: (row?.booking_id as string | null) ?? null, userId: (row?.user_id as string | null) ?? null };
      if (typeof row?.typed === 'string') return { ...who, transcript: row.typed, typed: true };
      let transcript = typeof row?.transcript === 'string' ? row.transcript : '';
      if (!transcript) {
        const recorded = (await callParts(db, callId)).filter((p) => p.transcriptId);
        if (!recorded.length || !deps.recall) throw new Error(`No transcript for call ${callId}`);
        const { team, prospect } = await callPeople(deps.control, orgId, who.bookingId);
        const spoken: Spoken[] = [];
        for (const { transcriptId, from, source, userId } of recorded) {
          const rep = source === 'app' ? await nameOf(userId) : null;
          const url = (await deps.recall.getTranscript(transcriptId!)).data?.download_url;
          if (!url) throw new Error('The transcript has no download link yet');
          spoken.push(...spokenLines(await deps.recall.downloadTranscript(url)).map((l) => ({ ...(source ? whoSpoke(l, source, rep, prospect) : l), at: l.at + from })));
        }
        transcript = spoken.map((l) => `${l.speaker}: ${l.text}`).join('\n');
        if (!transcript) throw new Error('The transcript is empty: nobody spoke while the call was recorded.');
        await set(orgId, callId, { transcript, lines: JSON.stringify(markSides(spoken, team, prospect)) });
      }
      return { ...who, transcript, typed: false };
    },
  });

  const notes = createStep({
    id: 'write-notes',
    inputSchema: Loaded,
    outputSchema: Written,
    retries: 2,
    execute: async ({ inputData }) => {
      const { orgId, callId, bookingId } = inputData;
      const db = await deps.control.openOrgDb(orgId);
      const row = (await db.execute({ sql: 'SELECT notes, lines FROM call_notes WHERE id = ?', args: [callId] })).rows[0];
      const saved = parse<CallNotes>(row?.notes);
      if (saved) return { ...inputData, notes: saved };
      const b = bookingId
        ? (await db.execute({ sql: 'SELECT b.payload, r.content FROM bookings b LEFT JOIN reports r ON r.booking_id = b.id WHERE b.id = ?', args: [bookingId] })).rows[0]
        : undefined;
      const report = parse<Report>(b?.content);
      const payload = parse<{ prospectName?: string }>(b?.payload) ?? {};
      const lines = inputData.typed ? [] : (parse<Line[]>(row?.lines) ?? []);
      const written = await writeCallNotes(deps.notesWriter, {
        prospect: { name: payload.prospectName ?? null, company: report?.company?.name || null },
        reportProblems: report?.problems?.map((p) => p.problem) ?? [],
        questions: report ? [...reportQuestions(report), ...numberQuestions(report)] : [],
        transcript: inputData.transcript,
        owner: lines.filter((l) => !l.rep).map((l) => l.text),
        together: lines.some((l) => l.speaker === IN_THE_ROOM),
        typed: inputData.typed,
      });
      await set(orgId, callId, { notes: JSON.stringify(written) });
      return { ...inputData, notes: written };
    },
  });

  const followUp = createStep({
    id: 'draft-follow-up',
    inputSchema: Written,
    outputSchema: Drafted,
    execute: async ({ inputData }) => {
      const { orgId, callId, bookingId, userId } = inputData;
      const done = async (result: z.infer<typeof Drafted>['followUp']) => {
        await set(orgId, callId, { follow_up: result });
        return { ...inputData, followUp: result };
      };
      if (!bookingId || !deps.followUpFiles || !deps.followUpWriter) return done('skipped');
      try {
        const store = followUpStore(await deps.control.openOrgDb(orgId), deps.followUpFiles, orgId, now);
        // A page the rep already drafted or edited is theirs: it is never replaced.
        if (await store.read(bookingId)) return done('kept');
        const input = await store.input(bookingId);
        if (!input) return done('skipped');
        input.company.name = (await deps.control.getOrg(orgId))?.name ?? '';
        input.notes = inputData.notes;
        await store.save(bookingId, await draftFollowUp(deps.followUpWriter, input));
        if (deps.followUpEmail) {
          await writeFollowUpEmail({ control: deps.control, ...deps.followUpEmail }, store, orgId, bookingId, userId).catch((error: unknown) => {
            console.warn(`[AFTER-CALL] follow-up email failed for ${callId}: ${errorText(error)}`);
          });
        }
        const { rows } = await (await deps.control.openOrgDb(orgId)).execute({ sql: 'SELECT updated_at FROM follow_ups WHERE booking_id = ?', args: [bookingId] });
        await set(orgId, callId, { follow_up_at: String(rows[0]!.updated_at) });
        return done('drafted');
      } catch (error) {
        console.warn(`[AFTER-CALL] follow-up draft failed for ${callId}: ${errorText(error)}`);
        return done('failed');
      }
    },
  });

  const crm = createStep({
    id: 'push-crm',
    inputSchema: Drafted,
    outputSchema: Done,
    execute: async ({ inputData }) => {
      const { orgId, callId, bookingId, userId, followUp: followUpResult } = inputData;
      const done = async (result: z.infer<typeof Done>['crm']) => {
        await set(orgId, callId, { crm: result });
        return { orgId, callId, followUp: followUpResult, crm: result };
      };
      const db = await deps.control.openOrgDb(orgId);
      const prior = (await db.execute({ sql: 'SELECT crm FROM call_notes WHERE id = ?', args: [callId] })).rows[0]?.crm;
      // A re-run never writes a second note.
      if (prior === 'written') return { orgId, callId, followUp: followUpResult, crm: 'written' as const };
      let client: Crm | null = null;
      try {
        client = (await deps.crmFor?.(orgId)) ?? null;
      } catch (error) {
        console.warn(`[AFTER-CALL] CRM lookup failed for ${callId}: ${errorText(error)}`);
      }
      const b = bookingId ? (await db.execute({ sql: 'SELECT prospect_email, payload FROM bookings WHERE id = ?', args: [bookingId] })).rows[0] : undefined;
      const email = typeof b?.prospect_email === 'string' ? b.prospect_email : null;
      if (!client || !email) return done('skipped');
      try {
        const name = parse<{ prospectName?: string }>(b?.payload)?.prospectName;
        const contactId = await client.ensureContact(email, name);
        const noteId = await client.addNote(contactId, { ...callNotesNote(inputData.notes, await nameOf(userId)), kind: 'meeting' });
        if (noteId) await set(orgId, callId, { crm_note: JSON.stringify({ crm: client.name, contactId, noteId } satisfies SavedCrmNote) });
        return done('written');
      } catch (error) {
        console.warn(`[AFTER-CALL] CRM note failed for ${callId}: ${errorText(error)}`);
        return done('failed');
      }
    },
  });

  const review = createStep({
    id: 'review-call',
    inputSchema: Done,
    outputSchema: Done,
    execute: async ({ inputData }) => {
      await reviewCall({ control: deps.control, reader: deps.callReader, now }, inputData.orgId, inputData.callId);
      return inputData;
    },
  });

  const finish = createStep({
    id: 'notify',
    inputSchema: Done,
    outputSchema: Done,
    execute: async ({ inputData, getStepResult }) => {
      const { orgId, callId } = inputData;
      const loaded = getStepResult(load) as z.infer<typeof Loaded>;
      const open = !!loaded.bookingId && (await endedOpen(await deps.control.openOrgDb(orgId), loaded.bookingId));
      await set(orgId, callId, { status: 'ready', error: null });
      const extra = [inputData.followUp === 'drafted' && 'a follow-up page draft', inputData.crm === 'written' && 'a note in your CRM'].filter(Boolean).join(' and ');
      await deps.notify(orgId, {
        userId: loaded.userId,
        kind: 'notes_ready',
        text: `Notes from your call are ready${extra ? `, with ${extra}` : ''}.${open ? NO_NEXT_STEP : ''}`,
        link: notesLink(loaded.bookingId),
      });
      return inputData;
    },
  });

  return createWorkflow({ id: 'afterCall', inputSchema: AfterCallInput, outputSchema: Done }).then(load).then(notes).then(followUp).then(crm).then(review).then(finish).commit();
}

/**
 * Runs the after-call workflow for one call. A run that does not succeed marks
 * the notes failed and tells the rep; the error is thrown for the caller to log.
 */
export async function runAfterCall(mastra: Mastra, control: ControlDb, notify: Notify, orgId: string, callId: string) {
  const run = await mastra.getWorkflow('afterCall').createRun({ resourceId: orgId });
  const result = await run.start({ inputData: { orgId, callId } });
  if (result.status === 'success') return result.result as z.infer<typeof Done>;
  const message = result.status === 'failed' ? errorText(result.error) : result.status;
  const db = await control.openOrgDb(orgId);
  const row = (await db.execute({ sql: 'SELECT booking_id, user_id, missed FROM call_notes WHERE id = ?', args: [callId] })).rows[0];
  await db.execute({
    sql: "UPDATE call_notes SET status = 'failed', error = ?, updated_at = ? WHERE id = ?",
    args: ['The notes could not be written from this call.', new Date().toISOString(), callId],
  });
  await notify(orgId, {
    userId: (row?.user_id as string | null) ?? null,
    kind: 'notes_failed',
    text: noNotesText(row?.missed, 'Notes from your call could not be written.'),
    link: notesLink((row?.booking_id as string | null) ?? null),
  });
  throw new Error(`After-call workflow ${result.status}: ${message}`);
}
