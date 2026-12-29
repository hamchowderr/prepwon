import type { Client } from '@libsql/client';
import { type Answered, type CallState, heardLast, type LastCall, NUMBER_KEYS, NUMBER_QUESTIONS, type Report, sameWebsite, settledProblems, type YesStep } from '@prepwon/domain';

type Notes = { goal?: string | null; agreed?: string[]; nextSteps?: { step: string }[]; openQuestions?: string[]; answered?: Answered[]; afterYes?: YesStep[]; example?: string | null };

function parse<T>(v: unknown): T | null {
  if (typeof v !== 'string') return null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
}

/** What was heard on a booking's call, or null when none ran. A calendar event's bot keeps the live call under its own id. */
export async function liveCallOf(db: Client, bookingId: string): Promise<CallState | null> {
  const { rows } = await db.execute({
    sql: `SELECT state FROM live_calls WHERE id IN (SELECT id FROM calls WHERE booking_id = ? UNION SELECT id FROM calendar_bots WHERE booking_id = ?)
          ORDER BY updated_at DESC LIMIT 1`,
    args: [bookingId, bookingId],
  });
  return parse<CallState>(rows[0]?.state);
}

/**
 * The last call with this booking's prospect, matched by their email, then by
 * their website, or null when there was none. Read when it is needed, not
 * saved in the report: the next call is often booked before the notes of this
 * one are written, and the page is opened later still.
 */
export async function lastCallFor(db: Client, bookingId: string): Promise<LastCall | null> {
  const self = (await db.execute({ sql: 'SELECT prospect_email, prospect_website, starts_at FROM bookings WHERE id = ?', args: [bookingId] })).rows[0];
  if (!self?.starts_at) return null;
  const email = String(self.prospect_email ?? '').trim().toLowerCase();
  const { rows } = await db.execute({
    sql: `SELECT id, prospect_email, prospect_website, starts_at FROM bookings
          WHERE id <> ? AND cancelled_at IS NULL AND starts_at < ? ORDER BY starts_at DESC`,
    args: [bookingId, String(self.starts_at)],
  });
  const byEmail = email ? rows.filter((r) => String(r.prospect_email ?? '').trim().toLowerCase() === email) : [];
  const earlier = byEmail.length ? byEmail : rows.filter((r) => sameWebsite(r.prospect_website as string | null, self.prospect_website as string | null));

  let last: LastCall | null = null;
  for (const b of earlier) {
    const id = String(b.id);
    const [noted, call, followUp, saved] = await Promise.all([
      db.execute({ sql: "SELECT notes FROM call_notes WHERE booking_id = ? AND status = 'ready' ORDER BY updated_at DESC LIMIT 1", args: [id] }),
      liveCallOf(db, id),
      db.execute({
        sql: `SELECT f.accepted_name, COUNT(e.id) AS opens, MAX(e.at) AS opened_at FROM follow_ups f
              LEFT JOIN follow_up_events e ON e.booking_id = f.booking_id AND e.kind = 'open'
              WHERE f.booking_id = ? AND f.status = 'published' GROUP BY f.booking_id`,
        args: [id],
      }),
      db.execute({ sql: 'SELECT content FROM reports WHERE booking_id = ?', args: [id] }),
    ]);
    const notes = parse<Notes>(noted.rows[0]?.notes);
    const said = call?.said ?? {};
    // How urgent it was belongs to that call.
    const { urgency: _then, ...funnel } = call?.funnel ?? {};
    const page = followUp.rows[0];
    const numbers = NUMBER_KEYS.flatMap((key) => (said[key] ? [{ key, value: said[key].value, quote: said[key].quote, on: String(b.starts_at) }] : []));
    // A meeting nobody joined says nothing about the next one.
    if (!notes && !numbers.length && !page) continue;

    const agreed = notes?.agreed?.length ? notes.agreed : (notes?.nextSteps ?? []).map((s) => s.step);
    last ??= {
      bookingId: id,
      at: String(b.starts_at),
      goal: notes?.goal ?? null,
      agreed,
      heard: heardLast(call, notes, agreed),
      open: notes?.openQuestions ?? [],
      numbers: [],
      answered: [],
      settled: [],
      page: page ? { opens: Number(page.opens), lastOpenedAt: (page.opened_at as string | null) ?? null, acceptedBy: (page.accepted_name as string | null) ?? null } : null,
    };
    const have = last;
    have.numbers.push(...numbers.filter((n) => !have.numbers.some((x) => x.key === n.key)));
    if (Object.keys(funnel).length) have.funnel = { ...funnel, ...have.funnel };
    const afterYes = notes?.afterYes?.length ? notes.afterYes : call?.afterYes;
    if (afterYes?.length) have.afterYes ??= afterYes;
    const answered = notes?.answered ?? [];
    have.answered.push(...answered.filter((a) => !have.answered.some((x) => x.question === a.question)));
    const report = parse<Report>(saved.rows[0]?.content);
    if (report) have.settled.push(...settledProblems(report, answered));
  }
  // A number is shown as a number, not once more as the words it was said in.
  const asked = new Set(last?.numbers.map((n) => NUMBER_QUESTIONS[n.key]));
  return last && { ...last, answered: last.answered.filter((a) => !asked.has(a.question)) };
}
