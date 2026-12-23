import type { ControlDb } from "@prepwon/db";

type Client = Awaited<ReturnType<ControlDb["openOrgDb"]>>;

/** One finished run of a booking's report. */
export interface ReportVersion {
  id: string;
  /** When the run ended, ISO. */
  madeAt: string;
  status: "ready" | "incomplete";
  /** Whether it is the report the call uses. */
  used: boolean;
}

/** A booking's saved runs, newest first. */
export async function reportVersions(db: Client, bookingId: string): Promise<ReportVersion[]> {
  const { rows } = await db.execute({
    sql: `SELECT v.id, v.made_at, v.status, v.id = r.version_id AS used FROM report_versions v JOIN reports r ON r.booking_id = v.booking_id
      WHERE v.booking_id = ? ORDER BY v.made_at DESC, v.rowid DESC`,
    args: [bookingId],
  });
  return rows.map((r) => ({ id: String(r.id), madeAt: String(r.made_at), status: r.status as ReportVersion["status"], used: r.used === 1 }));
}

/** Makes a saved run the booking's report, wherever the report is read. False while a report is being made, or for a run that is not this booking's. */
export async function chooseVersion(db: Client, bookingId: string, versionId: string, now: Date = new Date()): Promise<boolean> {
  const done = await db.execute({
    sql: `UPDATE reports SET (status, content, version_id) = (SELECT v.status, v.content, v.id FROM report_versions v WHERE v.id = ?1), run = NULL, updated_at = ?2
      WHERE booking_id = ?3 AND status != 'researching' AND EXISTS (SELECT 1 FROM report_versions v WHERE v.id = ?1 AND v.booking_id = ?3)`,
    args: [versionId, now.toISOString(), bookingId],
  });
  return done.rowsAffected === 1;
}
