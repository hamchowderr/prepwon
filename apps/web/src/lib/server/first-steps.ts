import type { ControlDb } from "@prepwon/db";
import type { FirstStepsDone } from "@/components/app/home-overview";

type Client = Awaited<ReturnType<ControlDb["openOrgDb"]>>;

/** What the company has set up already: a working calendar, and at least one service it sells; and whether this member has added people they know. */
export async function firstStepsDone(db: Client, userId: string): Promise<FirstStepsDone> {
  const r = (
    await db.execute({
      sql: "SELECT EXISTS (SELECT 1 FROM calendars WHERE status = 'connected') AS calendar, EXISTS (SELECT 1 FROM services) AS services, EXISTS (SELECT 1 FROM contacts WHERE user_id = ?) AS people",
      args: [userId],
    })
  ).rows[0]!;
  return { calendar: r.calendar === 1, services: r.services === 1, people: r.people === 1 };
}
