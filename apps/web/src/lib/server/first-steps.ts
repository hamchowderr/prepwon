import type { ControlDb } from "@prepwon/db";
import type { FirstStepsDone } from "@/components/app/home-overview";

type Client = Awaited<ReturnType<ControlDb["openOrgDb"]>>;

/** What the company has set up already: a working calendar, and at least one service it sells. */
export async function firstStepsDone(db: Client): Promise<FirstStepsDone> {
  const r = (
    await db.execute("SELECT EXISTS (SELECT 1 FROM calendars WHERE status = 'connected') AS calendar, EXISTS (SELECT 1 FROM services) AS services")
  ).rows[0]!;
  return { calendar: r.calendar === 1, services: r.services === 1 };
}
