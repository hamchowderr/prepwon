import type { ControlDb } from "@prepwon/db";
import type { DealStage, Lever } from "@prepwon/domain";
import { CARD_PROBLEMS, type CallFacts, type CallPeek, NO_FACTS } from "@/lib/call-card";
import type { Viewer } from "./practice";

type Client = Awaited<ReturnType<ControlDb["openOrgDb"]>>;

const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const num = (v: unknown) => (typeof v === "number" ? v : 0);

/** Every booking's facts for its card, by booking id. Only the parts of a report the card shows leave the database. */
export async function callFacts(db: Client, viewer: Viewer): Promise<Map<string, CallFacts>> {
  const [reports, practice, deals, notes, followUps, crm] = await Promise.all([
    db.execute(`SELECT booking_id, json_extract(content, '$.industry') AS industry, json_extract(content, '$.focus.lever') AS lever,
      json_extract(content, '$.company.description') AS about,
      (SELECT json_group_array(json_extract(value, '$.problem')) FROM json_each(content, '$.problems') WHERE key < ${CARD_PROBLEMS}) AS top_problems,
      json_array_length(content, '$.questions') AS questions, json_array_length(content, '$.problems') AS problems FROM reports WHERE content IS NOT NULL`),
    db.execute({
      sql: "SELECT booking_id, COUNT(*) AS n FROM practice_calls WHERE booking_id IS NOT NULL AND status != 'waiting' AND (? OR user_id = ?) GROUP BY booking_id",
      args: [viewer.owner, viewer.userId],
    }),
    db.execute("SELECT booking_id, stage, value, next_step, next_at FROM deals"),
    db.execute("SELECT booking_id, status FROM call_notes WHERE booking_id IS NOT NULL ORDER BY updated_at"),
    db.execute(`SELECT f.booking_id, f.status, f.accepted_at, f.email_subject,
      (SELECT COUNT(*) FROM follow_up_events e WHERE e.booking_id = f.booking_id AND e.kind = 'open') AS opens FROM follow_ups f`),
    db.execute("SELECT booking_id, status FROM crm_syncs"),
  ]);
  const facts = new Map<string, CallFacts>();
  const add = (id: unknown, more: Partial<CallFacts>) => facts.set(String(id), { ...(facts.get(String(id)) ?? NO_FACTS), ...more });
  for (const r of reports.rows)
    add(r.booking_id, { industry: str(r.industry), about: str(r.about), topProblems: parse<string[]>(r.top_problems) ?? [], start: str(r.lever) as Lever | null, questions: num(r.questions), problems: num(r.problems) });
  for (const r of practice.rows) add(r.booking_id, { practice: num(r.n) });
  for (const r of deals.rows)
    add(r.booking_id, {
      deal: { stage: r.stage as DealStage, value: typeof r.value === "number" ? r.value : null, nextStep: str(r.next_step), nextAt: str(r.next_at) },
    });
  // Oldest first, so a call's newest notes are the ones kept.
  for (const r of notes.rows) add(r.booking_id, { notes: r.status as CallFacts["notes"] });
  for (const r of followUps.rows)
    add(r.booking_id, { followUp: { shared: r.status === "published", opens: num(r.opens), accepted: r.accepted_at !== null, email: r.email_subject !== null } });
  for (const r of crm.rows) add(r.booking_id, { crm: r.status as CallFacts["crm"] });
  return facts;
}

/** The words behind one card's items, or null when the booking isn't this org's. */
export async function callPeek(db: Client, bookingId: string, viewer: Viewer): Promise<CallPeek | null> {
  const one = (sql: string, args: (string | boolean)[] = [bookingId]) => db.execute({ sql, args });
  const [booking, practice, notes, followUp, opens, crm] = await Promise.all([
    one("SELECT r.content FROM bookings b LEFT JOIN reports r ON r.booking_id = b.id WHERE b.id = ?"),
    one("SELECT COALESCE(started_at, created_at) AS at, seconds FROM practice_calls WHERE booking_id = ? AND status != 'waiting' AND (? OR user_id = ?) ORDER BY at DESC LIMIT 5", [
      bookingId,
      viewer.owner,
      viewer.userId,
    ]),
    one("SELECT notes FROM call_notes WHERE booking_id = ? ORDER BY updated_at DESC LIMIT 1"),
    one("SELECT published_at, accepted_at, accepted_name, email_subject FROM follow_ups WHERE booking_id = ?"),
    one("SELECT at FROM follow_up_events WHERE booking_id = ? AND kind = 'open' ORDER BY at DESC LIMIT 5"),
    one("SELECT note FROM crm_syncs WHERE booking_id = ?"),
  ]);
  if (!booking.rows[0]) return null;
  const report = parse<{ questions?: { ask: string }[]; problems?: { problem: string }[] }>(booking.rows[0].content);
  const said = parse<{ summary: string; nextSteps?: { step: string }[] }>(notes.rows[0]?.notes);
  const page = followUp.rows[0];
  return {
    questions: (report?.questions ?? []).map((q) => q.ask),
    problems: (report?.problems ?? []).map((p) => p.problem),
    practice: practice.rows.map((r) => ({ at: String(r.at), seconds: typeof r.seconds === "number" ? r.seconds : null })),
    notes: said && { summary: said.summary, nextSteps: (said.nextSteps ?? []).map((s) => s.step) },
    followUp: page
      ? {
          sharedAt: str(page.published_at),
          opens: opens.rows.map((r) => String(r.at)),
          acceptedAt: str(page.accepted_at),
          acceptedName: str(page.accepted_name),
          emailSubject: str(page.email_subject),
        }
      : null,
    crmNote: str(crm.rows[0]?.note),
  };
}

function parse<T>(v: unknown): T | null {
  if (typeof v !== "string") return null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
}
