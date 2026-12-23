import type { Client } from '@libsql/client';

import { buildReport, type Report } from './build.ts';

export type ReportStatus = 'ready' | 'incomplete';

/**
 * `reports.run`: while a report is made again, the status it had (`was`); after
 * a run that could not replace it, why (`failed`). Null after a run that did.
 */
export interface ReportRun {
  was?: ReportStatus;
  failed?: string;
}

/** The note on a report whose research failed. */
export const RESEARCH_FAILED = 'The research did not finish, so this report has no findings yet.';
const RUN_FAILED = 'The report could not be finished. Try running it again.';

/** The report a booking has now, and the status it had before this run claimed it. */
export async function savedReport(db: Client, bookingId: string): Promise<{ content: Report | null; status: ReportStatus } | null> {
  const row = (await db.execute({ sql: 'SELECT status, content, run FROM reports WHERE booking_id = ?', args: [bookingId] })).rows[0];
  if (!row) return null;
  const run = row.run == null ? null : (JSON.parse(String(row.run)) as ReportRun);
  const status = row.status === 'researching' ? (run?.was ?? 'incomplete') : (row.status as ReportStatus);
  return { content: row.content == null ? null : (JSON.parse(String(row.content)) as Report), status };
}

/**
 * Whether a run's report is worse than the one it would replace: it found
 * nothing where the earlier one has findings, or lost the likely problems.
 * Findings from another website are never kept.
 */
export function keepsEarlier(earlier: Report | null | undefined, next: Report, problemsFailed: boolean): boolean {
  // A run that crashed before 2026-12 saved only its notes, so `facts` can be missing.
  if (!earlier?.facts?.length || earlier.prospect.website !== next.prospect.website) return false;
  return next.facts.length === 0 || (problemsFailed && earlier.problems.length > 0);
}

/** Why a run could not replace the report, in plain words. */
export function failedReason(next: Report): string {
  const note = next.notes.at(-1);
  if (!note) return 'The research found nothing this time.';
  return note === RESEARCH_FAILED ? 'The research did not finish.' : note;
}

/** Ends a run that broke: the earlier report comes back, or the report is incomplete with a note. */
export async function endBrokenRun(db: Client, bookingId: string): Promise<void> {
  const saved = await savedReport(db, bookingId);
  const row = (await db.execute({ sql: 'SELECT payload FROM bookings WHERE id = ?', args: [bookingId] })).rows[0];
  if (!saved || !row) return;
  const p = JSON.parse(String(row.payload)) as { prospectName: string; prospectEmail: string; website: string };
  const empty = buildReport({ prospect: { name: p.prospectName, email: p.prospectEmail, website: p.website }, research: null, problems: [], playbook: null, notes: [RUN_FAILED] });
  const kept = keepsEarlier(saved.content, empty, true);
  await db.execute({
    sql: `UPDATE reports SET status = ?, content = ?, run = ?, updated_at = ? WHERE booking_id = ? AND status = 'researching'`,
    args: [
      kept ? saved.status : 'incomplete',
      JSON.stringify(kept ? saved.content : empty),
      kept ? JSON.stringify({ failed: 'The run stopped before the end.' } satisfies ReportRun) : null,
      new Date().toISOString(),
      bookingId,
    ],
  });
}
