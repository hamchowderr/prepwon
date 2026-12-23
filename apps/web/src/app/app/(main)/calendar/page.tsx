import type { Metadata } from "next";
import { headers } from "next/headers";
import { CalendarAccounts } from "@/components/app/calendar-accounts";
import type { CalendarEvent } from "@/lib/calendars";
import { loadCalendars, loadEvents } from "@/lib/server/calendars";
import { requireOrg } from "@/lib/server/session";
import { CalendarView } from "./calendar-view";

export const metadata: Metadata = { title: "Calendar" };
export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;

const NOTICE: Record<string, { tone: "good" | "warn"; text: string }> = {
  connected: { tone: "good", text: "Your calendar is connected. Sales calls get a report and a bot." },
  removed: { tone: "good", text: "The calendar is disconnected. Its meetings no longer get a bot." },
  failed: { tone: "warn", text: "That didn't work: the calendar sign-in did not finish. Try again, and allow Prepwon to read your calendar." },
  "not-removed": { tone: "warn", text: "That calendar could not be disconnected. Try again in a moment." },
  skipped: { tone: "good", text: "Skipped. No bot joins that meeting." },
  unskipped: { tone: "good", text: "The bot is back on that meeting." },
  sales: { tone: "good", text: "Saved. Prepwon writes a report for that meeting. A bot joins if it has a meeting link." },
  "not-sales": { tone: "good", text: "Saved. That meeting gets no report and no bot, and neither do later ones with the same guest." },
  "bot-only": { tone: "good", text: "Saved. A bot joins that meeting, with no report." },
  "skip-failed": { tone: "warn", text: "That meeting could not be changed. Try again in a moment." },
};

/** The rep's calendars and their coming meetings, or a sample agenda until one is connected. */
export default async function CalendarPage({ searchParams }: { searchParams: Search }) {
  const { org } = await requireOrg();
  const cookie = (await headers()).get("cookie");
  const params = await searchParams;
  const loaded = await loadCalendars(org.id, cookie);
  const view = loaded && "view" in loaded ? loaded.view : null;

  let events: CalendarEvent[] | null = null;
  let error = loaded && "error" in loaded ? loaded.error : null;
  if (view && view.calendars.length > 0) {
    const lists = await Promise.all(
      view.calendars.map(async (c) => {
        const l = await loadEvents(org.id, c.id, cookie);
        return "error" in l ? l : l.map((e) => ({ ...e, calendarId: c.id }));
      }),
    );
    events = lists
      .flatMap((l) => {
        if ("error" in l) {
          error ??= l.error;
          return [];
        }
        return l;
      })
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
  }
  const notice = typeof params.calendar === "string" ? (NOTICE[params.calendar] ?? null) : null;

  return (
    <CalendarView
      accounts={<CalendarAccounts view={view} from="calendar" />}
      events={events}
      notice={notice}
      error={error}
    />
  );
}
