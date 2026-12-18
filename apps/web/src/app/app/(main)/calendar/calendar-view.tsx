"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Chip, PageTitle, Panel, PanelHead, SampleNote } from "@/components/app/parts";
import { Switch } from "@/components/ui/switch";
import { type CalendarEvent, SKIP_LABEL } from "@/lib/calendars";
import { AGENDA } from "@/lib/sample";
import { cn } from "@/lib/utils";
import { markSalesCall, skipMeeting } from "./actions";

const RULES = [
  { id: "booked", title: "Booked sales calls only", body: "Bots join events booked through your booking tool or CRM." },
  {
    id: "outside",
    title: "Any meeting with someone outside the company",
    body: "Recommended for reps who also book by email.",
  },
  { id: "manual", title: "Only meetings I turn on", body: "Nothing joins unless you flip it on below." },
];

const SETTINGS = [
  "Skip meetings with only my team",
  "Join 1 minute early",
  "Leave if not let in after 10 minutes",
  "Read the website when a call is booked",
];

type Notice = { tone: "good" | "warn"; text: string };

/**
 * The rep's calendars and which of their meetings get a bot (Calendar.html).
 * With a calendar connected it lists the real meetings; until then a sample agenda.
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
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
      <PageTitle
        title="Calendar"
        lede="Connect your calendar and a bot joins your meetings with people from outside your company."
      />
      {notice && (
        <p
          role={notice.tone === "warn" ? "alert" : "status"}
          className={cn(
            "m-0 rounded-[10px] px-4 py-3 text-sm font-semibold",
            notice.tone === "good" ? "bg-pw-good-bg text-pw-good" : "bg-pw-warn-bg text-pw-warn",
          )}
        >
          {notice.text}
        </p>
      )}
      {error && (
        <p role="alert" className="m-0 rounded-[10px] bg-pw-warn-bg px-4 py-3 text-sm font-semibold text-pw-warn">
          {error}
        </p>
      )}
      {events ? <RealCalendar accounts={accounts} events={events} /> : <SampleCalendar accounts={accounts} />}
    </div>
  );
}

function CalendarsPanel({ accounts }: { accounts: React.ReactNode }) {
  return (
    <Panel aria-labelledby="calendars-title">
      <PanelHead id="calendars-title" title="Your Calendars" />
      <p className="m-0 px-5 pb-3 text-sm text-pw-ink2">
        Each rep connects their own. Bookings from your booking tool land on these calendars, so bots find them here.
      </p>
      {accounts}
      <p className="m-0 border-t border-pw-line px-5 py-3 text-xs text-pw-ink3">
        A meeting that isn&apos;t on a calendar? <Link href="/app/live" className="underline">Send a bot by link</Link>.
      </p>
    </Panel>
  );
}

/** The rep's own time zone, known only in the browser; UTC until then so the first render matches the server's. */
function useTimeZone(): string {
  const [zone, setZone] = useState("UTC");
  useEffect(() => setZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  return zone;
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

/** One small form button that skips a meeting (or its series), or undoes that. */
function SkipButton({ ev, scope, undo, children }: { ev: CalendarEvent; scope: "event" | "series"; undo?: boolean; children: string }) {
  return (
    <form action={skipMeeting}>
      <input type="hidden" name="calendar" value={ev.calendarId ?? ""} />
      <input type="hidden" name="event" value={ev.id} />
      <input type="hidden" name="scope" value={scope} />
      {undo && <input type="hidden" name="undo" value="1" />}
      <button
        type="submit"
        aria-label={`${children}: ${ev.title}`}
        className="rounded-full border border-pw-line px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-pw-ink2 hover:border-pw-ink3 hover:text-pw-ink"
      >
        {children}
      </button>
    </form>
  );
}

/** Marks a meeting a sales call or not; on a mark Prepwon made itself, the other answer. */
function SalesButton({ ev }: { ev: CalendarEvent }) {
  const label = ev.salesCall ? "Not A Sales Call" : "Sales Call";
  // Going back to Prepwon's guess is the same as the opposite answer, so a mark that matches the guess is cleared.
  const value = ev.salesCall ? "no" : "yes";
  return (
    <form action={markSalesCall}>
      <input type="hidden" name="calendar" value={ev.calendarId ?? ""} />
      <input type="hidden" name="event" value={ev.id} />
      <input type="hidden" name="sales" value={value} />
      <button
        type="submit"
        aria-label={`${label}: ${ev.title}`}
        className="rounded-full border border-pw-line px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-pw-ink2 hover:border-pw-ink3 hover:text-pw-ink"
      >
        {label}
      </button>
    </form>
  );
}

/** The bot chip, with Skip (and Skip Series) on a meeting that gets a bot, or Undo on a skipped one. */
function BotControls({ ev }: { ev: CalendarEvent }) {
  const buttons = !ev.calendarId
    ? null
    : ev.skipped
      ? <SkipButton ev={ev} scope={ev.skipped} undo>Undo</SkipButton>
      : ev.decision.record
        ? (
            <>
              <SalesButton ev={ev} />
              <SkipButton ev={ev} scope="event">Skip</SkipButton>
              {ev.seriesId && <SkipButton ev={ev} scope="series">Skip Series</SkipButton>}
            </>
          )
        : null;
  return (
    <span className="flex flex-wrap items-center justify-end gap-2">
      {botChip(ev)}
      {ev.decision.record && !ev.skipped && <Chip tone={ev.salesCall ? "good" : undefined}>{ev.salesCall ? "Report" : "No Report"}</Chip>}
      {buttons}
    </span>
  );
}

function RealCalendar({ accounts, events }: { accounts: React.ReactNode; events: CalendarEvent[] }) {
  const zone = useTimeZone();
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: zone });
  const time = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone });
  const days: { day: string; items: CalendarEvent[] }[] = [];
  for (const ev of events) {
    const d = day(ev.startAt);
    const last = days.at(-1);
    if (last?.day === d) last.items.push(ev);
    else days.push({ day: d, items: [ev] });
  }
  const joining = events.filter((e) => e.decision.record && e.bot !== "failed").length;

  return (
    <div className="grid gap-5 xl:grid-cols-[24rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <CalendarsPanel accounts={accounts} />
        <Panel aria-labelledby="rule-title">
          <PanelHead id="rule-title" title="Which Calls Get a Bot" />
          <p className="m-0 px-5 pb-5 text-sm text-pw-ink2">
            Meetings with a meeting link and at least one guest from outside your company. Meetings with only your team, and
            meetings you declined, are skipped. Skip any other meeting, or its whole series, from the list. A report is written
            only for sales calls: one to three guests from one company, not a repeating meeting. Mark any meeting either way.
          </p>
        </Panel>
      </div>
      <Panel className="self-start overflow-hidden" aria-labelledby="coming-title">
        <PanelHead id="coming-title" title="Coming Up" aside={`${joining} ${joining === 1 ? "bot" : "bots"} scheduled`} />
        {days.length === 0 && <p className="m-0 px-5 pb-5 text-sm text-pw-ink2">No meetings coming up on your calendar.</p>}
        {days.map((d) => (
          <div key={d.day}>
            <p className="m-0 bg-pw-panel px-5 py-2 text-xs font-bold tracking-[0.08em] text-pw-warn uppercase">{d.day}</p>
            <ul className="m-0 list-none p-0">
              {d.items.map((ev) => (
                <li
                  key={ev.id}
                  className={cn(
                    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-pw-line px-5 py-3 sm:grid-cols-[8rem_minmax(0,1fr)_auto]",
                    !ev.decision.record && "bg-pw-panel/50",
                  )}
                >
                  <span className="font-mono text-xs text-pw-ink2 max-sm:col-span-2">
                    {time(ev.startAt)} – {time(ev.endAt)}
                  </span>
                  <span className="min-w-0 leading-tight">
                    <span className="block text-sm font-bold break-words text-pw-ink">{ev.title}</span>
                    <span className="text-xs text-pw-ink3">
                      {meetingApp(ev.meetingUrl)}
                      {ev.guests.length > 0 && ` · ${ev.guests.length} ${ev.guests.length === 1 ? "guest" : "guests"}`}
                    </span>
                  </span>
                  <BotControls ev={ev} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Panel>
    </div>
  );
}

function SampleCalendar({ accounts }: { accounts: React.ReactNode }) {
  const [rule, setRule] = useState("outside");
  const [bots, setBots] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(AGENDA.flatMap((d) => d.items.map((i) => [i.title, i.bot]))),
  );

  return (
    <>
      <SampleNote>Sample agenda. Your own calls show here once a calendar is connected.</SampleNote>
      <div className="grid gap-5 xl:grid-cols-[24rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <CalendarsPanel accounts={accounts} />

          <Panel>
            <PanelHead title="Which calls get a bot" />
            <div className="flex flex-col gap-2 px-5 pb-5" role="radiogroup" aria-label="Which calls get a bot">
              {RULES.map((r) => (
                <label
                  key={r.id}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-[10px] border border-pw-line p-3",
                    rule === r.id && "border-2 border-pw-accent bg-pw-hl",
                  )}
                >
                  <input
                    type="radio"
                    name="rule"
                    value={r.id}
                    checked={rule === r.id}
                    onChange={() => setRule(r.id)}
                    className="mt-1 accent-[var(--pw-accent)]"
                  />
                  <span>
                    <span className="block text-sm font-bold text-pw-ink">{r.title}</span>
                    <span className="block text-xs text-pw-ink2">{r.body}</span>
                  </span>
                </label>
              ))}
            </div>
          </Panel>

          <Panel>
            <PanelHead title="Every scheduled bot" />
            <ul className="m-0 flex list-none flex-col gap-3 px-5 pb-5">
              {SETTINGS.map((s) => (
                <li key={s} className="flex items-center justify-between gap-3 text-sm text-pw-ink">
                  <label htmlFor={`set-${s}`}>{s}</label>
                  <Switch id={`set-${s}`} defaultChecked />
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <Panel className="self-start overflow-hidden">
          <PanelHead title="Next 2 days" aside={`${Object.values(bots).filter(Boolean).length} bots scheduled`} />
          {AGENDA.map((day) => (
            <div key={day.day}>
              <p className="m-0 bg-pw-panel px-5 py-2 text-xs font-bold tracking-[0.08em] text-pw-warn uppercase">{day.day}</p>
              <ul className="m-0 list-none p-0">
                {day.items.map((item) => {
                  const on = bots[item.title] ?? false;
                  const id = `bot-${item.title}`;
                  return (
                    <li
                      key={item.title}
                      className={cn(
                        "grid grid-cols-[1fr_auto] items-center gap-3 border-t border-pw-line px-5 py-3 sm:grid-cols-[8rem_1fr_auto]",
                        !on && "bg-pw-panel/50",
                      )}
                    >
                      <span className="font-mono text-xs text-pw-ink2 max-sm:col-span-2">{item.time}</span>
                      <span className="leading-tight">
                        <span className="block text-sm font-bold text-pw-ink">{item.title}</span>
                        <span className="text-xs text-pw-ink3">
                          {item.detail}
                          {item.note && <span className="font-bold text-pw-warn underline"> · {item.note}</span>}
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        <label htmlFor={id} className="text-xs font-semibold text-pw-ink2">
                          {on ? "Bot joins" : "No bot"}
                        </label>
                        <Switch
                          id={id}
                          checked={on}
                          disabled={Boolean(item.note)}
                          onCheckedChange={(v) => setBots((b) => ({ ...b, [item.title]: v }))}
                        />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </Panel>
      </div>
    </>
  );
}
