import type { ControlDb } from '@prepwon/db';
import { onlyOurSide } from '@prepwon/domain';
import { isNotetaker, type RecallClient } from '@prepwon/meetings';

/** Who a call was between: the company's own people, and the prospect a booking names. */
export async function callPeople(control: ControlDb, orgId: string, bookingId: string | null): Promise<{ team: string[]; prospect: string | null }> {
  const team = await control.client.execute({ sql: 'SELECT u.name FROM org_members m JOIN auth_user u ON u.id = m.user_id WHERE m.org_id = ?', args: [orgId] });
  const db = await control.openOrgDb(orgId);
  const booking = bookingId ? (await db.execute({ sql: "SELECT json_extract(payload, '$.prospectName') AS name FROM bookings WHERE id = ?", args: [bookingId] })).rows[0] : undefined;
  return { team: team.rows.map((r) => String(r.name ?? '')), prospect: typeof booking?.name === 'string' ? booking.name : null };
}

/**
 * Whether nobody but the rep's side and notetakers joined a recorded call. It
 * only suggests an outcome, so when Recall cannot say who was there, or someone
 * has no name, the answer is no.
 */
export async function nobodyElseJoined(deps: { control: ControlDb; recall: RecallClient }, orgId: string, bookingId: string, recordingId: string): Promise<boolean> {
  try {
    const people = (await deps.recall.getParticipants(recordingId)) ?? [];
    const { team, prospect } = await callPeople(deps.control, orgId, bookingId);
    const joined = people.map((p) => ({ name: p.name ?? '', isHost: p.is_host === true })).filter((p) => !isNotetaker(p.name));
    return joined.every((p) => p.name.trim()) && onlyOurSide(joined, team, prospect);
  } catch (error) {
    console.warn(`[AFTER-CALL] could not read who joined recording ${recordingId}: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}

/** The notice for a call with no notes: when nobody else joined, that is why. */
export const noNotesText = (missed: unknown, otherwise: string) => (missed === 1 ? "Only your side joined your call, so it has no notes. Open it to say they didn't show." : otherwise);
