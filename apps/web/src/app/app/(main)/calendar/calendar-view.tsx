"use client";

import { Info, Users, Video } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Calendar } from "@/components/calendar";
import type { EventColor, EventDetailsRenderProps, ViewType } from "@/components/calendar-types";
import { Chip, PageTitle, Panel, PanelHead, pageFrame } from "@/components/app/parts";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { botsScheduled, type MeetingItem, toItems } from "@/lib/calendar-items";
import { type CalendarEvent, happens, SKIP_LABEL } from "@/lib/calendars";
import { cn } from "@/lib/utils";
import { markSalesCall, skipMeeting } from "./actions";

type Notice = { tone: "good" | "warn"; text: string };

const LEGEND: { color: EventColor; label: string }[] = [
  { color: "green", label: "Bot And Report" },
  { color: "purple", label: "Report Only" },
  { color: "blue", label: "Bot Only" },
  { color: "gray", label: "No Bot Or Report" },
  { color: "red", label: "Bot Failed" },
];

const SWATCH: Record<string, string> = {
  green: "bg-event-green",
  purple: "bg-event-purple",
  blue: "bg-event-blue",
  gray: "bg-event-gray",
  red: "bg-event-red",
};

/**
 * The rep's meetings on a real calendar (week, day, month, agenda), coloured by
 * whether a bot joins and a report is written. Clicking a meeting opens its
 * actions. Calendars are connected on Connections.
 */
export function CalendarView({
  accounts,
  events,
  notice,
  error,
}: {
  accounts: React.ReactNode;
  events: CalendarEvent[] | null;
  notice: Notice | null;
  error: string | null;
}) {
  return (
    <div className={pageFrame}>
      <PageTitle title="Calendar" lede="Your meetings, and which ones get a bot and a report." />
      {notice && (
        <p
          role={notice.tone === "warn" ? "alert" : "status"}
          className={cn(
            "m-0 rounded-pw-10 px-4 py-3 text-sm font-semibold",
            notice.tone === "good" ? "bg-pw-good-bg text-pw-good" : "bg-pw-warn-bg text-pw-warn",
          )}
        >
          {notice.text}
        </p>
      )}
      {error && (
        <p role="alert" className="m-0 rounded-pw-10 bg-pw-warn-bg px-4 py-3 text-sm font-semibold text-pw-warn">
          {error}
        </p>
      )}
      {events ? <MeetingCalendar events={events} /> : <ConnectFirst accounts={accounts} />}
    </div>
  );
}

function ConnectFirst({ accounts }: { accounts: React.ReactNode }) {
  return (
    <Panel aria-labelledby="connect-title">
      <PanelHead id="connect-title" title="Connect Your Calendar" />
      <p className="m-0 px-5 pb-3 text-sm text-pw-ink2">
        Your meetings show here once your calendar is connected. Sales calls get a report and a notetaker.
      </p>
      {accounts}
    </Panel>
  );
}

/** The rep's own phone gets one day at a time; wider screens a week. */
function useStartView(): ViewType | null {
  const [view, setView] = useState<ViewType | null>(null);
  useEffect(() => setView(window.matchMedia("(max-width: 639px)").matches ? "day" : "week"), []);
  return view;
}

function MeetingCalendar({ events }: { events: CalendarEvent[] }) {
  const items = useMemo(() => toItems(events), [events]);
  const startView = useStartView();
  const bots = botsScheduled(events);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-sm font-bold text-pw-ink">
          {bots} {bots === 1 ? "Bot" : "Bots"} Scheduled
        </span>
        <ul aria-label="Colours" className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0">
          {LEGEND.map((l) => (
            <li key={l.color} className="flex items-center gap-1.5 text-xs whitespace-nowrap text-pw-ink2">
              <span aria-hidden="true" className={cn("size-2.5 rounded-full", SWATCH[l.color])} />
              {l.label}
            </li>
          ))}
        </ul>
        <span className="ml-auto flex items-center gap-3">
          <Popover>
            <PopoverTrigger className="flex items-center gap-1 text-xs font-semibold whitespace-nowrap text-pw-ink2 hover:text-pw-ink">
              <Info className="size-3.5" aria-hidden="true" />
              Which Meetings Get A Bot
            </PopoverTrigger>
            <PopoverContent className="w-80 text-sm text-pw-ink2">
              Sales calls get a report and a bot: one to three guests from one company outside yours, not a repeating meeting.
              Group calls, shows, weekly check-ins, team meetings and meetings you declined get neither. Phone and in-person calls
              get a report and no bot. Click a meeting to mark it either way, or to add a bot. When you mark one Not A Sales Call,
              later meetings with the same guest are left out too.
            </PopoverContent>
          </Popover>
          <Link href="/app/connections" className="text-xs font-semibold whitespace-nowrap text-pw-ink2 underline hover:text-pw-ink">
            Manage Calendars
          </Link>
        </span>
      </div>
      <section
        aria-label="Meetings"
        className="h-[calc(100svh-15rem)] min-h-[34rem] overflow-hidden rounded-pw-14 border border-pw-line bg-pw-surface"
      >
        {startView && (
          <Calendar<MeetingItem>
            events={items}
            defaultView={startView}
            createEvent={() => null}
            renderEventDetails={(props) => <MeetingDetails {...props} />}
            scrollToHour={8}
          />
        )}
      </section>
    </>
  );
}

function meetingApp(url: string | null): string {
  if (!url) return "No meeting link";
  if (/zoom\.us/.test(url)) return "Zoom";
  if (/meet\.google\.com/.test(url)) return "Google Meet";
  if (/teams\.(microsoft|live)\.com/.test(url)) return "Microsoft Teams";
  if (/webex\.com/.test(url)) return "Webex";
  return "Meeting link";
}

function botChip(ev: CalendarEvent): React.ReactNode {
  if (ev.skipped) return <Chip>{ev.skipped === "series" ? "Series Skipped" : "Skipped"}</Chip>;
  if (ev.bot === "failed") return <Chip tone="warn">Bot Failed</Chip>;
  if (ev.decision.record) return <Chip tone="good">Bot Joins</Chip>;
  return <Chip>No Bot · {SKIP_LABEL[ev.decision.reason]}</Chip>;
}

const ACTION =
  "rounded-full border border-pw-line px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-pw-ink2 hover:border-pw-ink3 hover:text-pw-ink";

/** One small form button that skips a meeting (or its series), or undoes that. */
function SkipButton({ ev, scope, undo, children }: { ev: CalendarEvent; scope: "event" | "series"; undo?: boolean; children: string }) {
  return (
    <form action={skipMeeting}>
      <input type="hidden" name="calendar" value={ev.calendarId ?? ""} />
      <input type="hidden" name="event" value={ev.id} />
      <input type="hidden" name="scope" value={scope} />
      {undo && <input type="hidden" name="undo" value="1" />}
      <button type="submit" aria-label={`${children}: ${ev.title}`} className={ACTION}>
        {children}
      </button>
    </form>
  );
}

/** Marks a meeting a sales call or not, or adds a bot alone. Going back to Prepwon's guess is the same as the opposite answer. */
function MarkButton({ ev, mark }: { ev: CalendarEvent; mark: "yes" | "no" | "bot" }) {
  const label = { yes: "Sales Call", no: "Not A Sales Call", bot: "Add Bot" }[mark];
  return (
    <form action={markSalesCall}>
      <input type="hidden" name="calendar" value={ev.calendarId ?? ""} />
      <input type="hidden" name="event" value={ev.id} />
      <input type="hidden" name="sales" value={mark} />
      <button type="submit" aria-label={`${label}: ${ev.title}`} className={ACTION}>
        {label}
      </button>
    </form>
  );
}

/** The popover for a clicked meeting: when, where, who, what happens, and its actions. */
function MeetingDetails({ event }: EventDetailsRenderProps<MeetingItem>) {
  const ev = event.meeting;
  const time = (d: Date) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const day = event.start.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const canAct = Boolean(ev.calendarId);
  return (
    <div className="flex w-80 max-w-full flex-col gap-3 p-4 text-sm">
      <div>
        <p className="m-0 font-bold break-words text-pw-ink">{ev.title}</p>
        <p className="m-0 text-xs text-pw-ink3">
          {day} · {time(event.start)} – {time(event.end)}
        </p>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-xs text-pw-ink2">
        <li className="flex items-center gap-2">
          <Video className="size-3.5 shrink-0" aria-hidden="true" />
          {meetingApp(ev.meetingUrl)}
        </li>
        <li className="flex items-start gap-2">
          <Users className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">
            {ev.guests.length === 0
              ? "No guests"
              : ev.guests
                  .slice(0, 3)
                  .map((g) => g.name ?? g.email)
                  .join(", ") + (ev.guests.length > 3 ? ` and ${ev.guests.length - 3} more` : "")}
          </span>
        </li>
      </ul>
      <div className="flex flex-wrap gap-2">
        {botChip(ev)}
        {happens(ev) && !ev.skipped && <Chip tone={ev.salesCall ? "good" : undefined}>{ev.salesCall ? "Report" : "No Report"}</Chip>}
      </div>
      {canAct && (
        <div className="flex flex-wrap gap-2 border-t border-pw-line pt-3">
          {ev.skipped ? (
            <SkipButton ev={ev} scope={ev.skipped} undo>
              Undo
            </SkipButton>
          ) : happens(ev) ? (
            <>
              <MarkButton ev={ev} mark={ev.salesCall ? "no" : "yes"} />
              {!ev.decision.record && ev.decision.reason === "not_sales" && <MarkButton ev={ev} mark="bot" />}
              {(ev.decision.record || ev.salesCall) && (
                <SkipButton ev={ev} scope="event">
                  Skip
                </SkipButton>
              )}
              {ev.seriesId && (ev.decision.record || ev.salesCall) && (
                <SkipButton ev={ev} scope="series">
                  Skip Series
                </SkipButton>
              )}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
