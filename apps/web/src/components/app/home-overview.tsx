import { CalendarDays, CalendarPlus, CircleCheck, ClipboardCheck, FileText, Handshake, SquareLibrary, Trophy, Users } from "lucide-react";
import { amountsText } from "@prepwon/domain";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { callName, type HomeOverview } from "@/lib/home";
import type { BookedCall } from "@/lib/server/calls";
import { LocalTime } from "./local-time";
import { Chip, pageFrame, primaryAction } from "./parts";

function Stat({ icon: Icon, label, value, note, href }: { icon: typeof Trophy; label: string; value: string; note: string; href: string }) {
  return (
    <Link href={href} className="group rounded-pw-14">
      <Card className="h-full gap-1.5 border-pw-line bg-pw-surface py-3 shadow-none transition-colors group-hover:border-pw-ink3">
        <CardHeader className="flex items-center gap-2 px-4">
          <Icon className="size-4 text-pw-ink3" aria-hidden="true" />
          <CardDescription className="text-xs font-bold whitespace-nowrap text-pw-ink3">{label}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-1 px-4">
          <span className="font-serif text-[2rem] leading-none font-medium text-pw-ink tabular-nums">{value}</span>
          <span className="truncate text-xs text-pw-ink2">{note}</span>
        </CardContent>
      </Card>
    </Link>
  );
}

function reportChip(call: BookedCall) {
  if (!call.report || call.report.status === "researching") return <Chip tone="accent">Report Running</Chip>;
  if (call.report.status === "ready") return <Chip tone="good">Report Ready</Chip>;
  return <Chip tone="warn">Report Incomplete</Chip>;
}

function CallRow({ call, action }: { call: BookedCall; action: React.ReactNode }) {
  return (
    <Item asChild size="sm" className="rounded-pw-10 px-3 py-2 hover:bg-pw-panel">
      <Link href={`/app/report/${call.bookingId}`}>
        <ItemContent className="min-w-0">
          <ItemTitle className="truncate text-sm font-bold text-pw-ink">{callName(call)}</ItemTitle>
          <ItemDescription className="truncate text-xs text-pw-ink3">
            {call.startsAt ? <LocalTime iso={call.startsAt} /> : "No time set"}
            {call.prospect.email && ` · ${call.prospect.email}`}
          </ItemDescription>
        </ItemContent>
        <ItemActions>{action}</ItemActions>
      </Link>
    </Item>
  );
}

function ListCard({ id, title, aside, children }: { id: string; title: string; aside: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card aria-labelledby={id} role="region" className="min-h-0 gap-1 border-pw-line bg-pw-surface py-3 shadow-none">
      <CardHeader className="flex items-center justify-between gap-3 px-5">
        <CardTitle id={id} className="text-base font-bold text-pw-ink">
          {title}
        </CardTitle>
        {aside}
      </CardHeader>
      <CardContent className="min-h-0 px-2">{children}</CardContent>
    </Card>
  );
}

/** Home for a company with calls: the team's week on one screen, each item opening its own page. */
export function HomeOverviewView({ overview }: { overview: HomeOverview }) {
  const o = overview;
  return (
    <div className={pageFrame}>
      <h1 className="m-0 font-serif text-[1.75rem] leading-tight font-medium text-pw-ink">This Week</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={CalendarDays} label="Calls This Week" value={String(o.week)} note="Next 7 days, whole team" href="/app/calls" />
        <Stat
          icon={FileText}
          label="Reports Ready"
          value={`${o.reports.ready} of ${o.week}`}
          note={o.reports.running ? `${o.reports.running} still being written` : "Nothing still being written"}
          href="/app/report"
        />
        <Stat icon={ClipboardCheck} label="Outcomes To Log" value={String(o.toLog.length)} note="Past calls with no outcome" href="/app/calls" />
        <Stat
          icon={Trophy}
          label="Won This Month"
          value={String(o.won.count)}
          note={amountsText({ price: o.won.value || null, monthly: o.won.monthly || null }, `${o.open} open with a next step`)}
          href="/app/deals"
        />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <ListCard
          id="home-coming"
          title="Coming Up"
          aside={
            <Link href="/app/calls" className="text-sm font-bold text-pw-ink2 no-underline hover:text-pw-ink">
              All Calls
            </Link>
          }
        >
          {o.upcoming.length === 0 ? (
            <p className="m-0 px-3 py-2 text-sm text-pw-ink2">Nothing coming up. New bookings and sales calls on your calendar show here.</p>
          ) : (
            <ItemGroup className="gap-0">
              {o.upcoming.map((c) => (
                <CallRow key={c.bookingId} call={c} action={reportChip(c)} />
              ))}
            </ItemGroup>
          )}
        </ListCard>
        <ListCard id="home-log" title="Outcomes To Log" aside={<Chip>{o.toLog.length}</Chip>}>
          {o.toLog.length === 0 ? (
            <p className="m-0 px-3 py-2 text-sm text-pw-ink2">Every call from the last 30 days has its outcome saved.</p>
          ) : (
            <ItemGroup className="gap-0">
              {o.toLog.map((c) => (
                <CallRow key={c.bookingId} call={c} action={<Chip tone="warn">Save Outcome</Chip>} />
              ))}
            </ItemGroup>
          )}
        </ListCard>
      </div>
    </div>
  );
}

/** Which first steps the company has already done. */
export interface FirstStepsDone {
  calendar: boolean;
  services: boolean;
  /** The signed-in person has contacts on their First Clients list. */
  people: boolean;
}

const STEPS: { icon: typeof Trophy; title: string; body: string; href: string; done?: keyof FirstStepsDone }[] = [
  { icon: CalendarPlus, title: "Connect Your Calendar", body: "Sales calls on it get a report and a notetaker.", href: "/app/calendar", done: "calendar" },
  { icon: SquareLibrary, title: "Add Your Services", body: "Reports point to the service that fits, at your price.", href: "/app/playbooks", done: "services" },
  { icon: Users, title: "Find Your First Client", body: "Messages to people you know, asking who they know.", href: "/app/first-clients", done: "people" },
  { icon: Handshake, title: "See A Sample Report", body: "What a report looks like before your first call.", href: "/app/report" },
];

/** Home before the company's first booking: the steps that get the first report written, each ticked once it is done. */
export function HomeFirstSteps({ done }: { done: FirstStepsDone }) {
  const isDone = (s: (typeof STEPS)[number]) => !!s.done && done[s.done];
  const next = STEPS.find((s) => !isDone(s))!;
  return (
    <div className={pageFrame}>
      <Empty className="gap-4 border border-solid border-pw-line bg-pw-surface p-5 md:p-6">
        <EmptyHeader className="max-w-none gap-1">
          <EmptyMedia variant="icon">
            <CalendarDays />
          </EmptyMedia>
          <EmptyTitle className="font-serif text-2xl text-pw-ink">
            <h1 className="m-0 font-[inherit] text-[inherit]">Get Your First Report</h1>
          </EmptyTitle>
          <EmptyDescription className="text-pw-ink2">
            {done.calendar
              ? "Your calendar is connected. The next sales call booked on it gets a report."
              : "Connect your calendar. Prepwon writes a report before each sales call on it."}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="max-w-none">
          <ul className="m-0 grid w-full list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-4" aria-label="First Steps">
            {STEPS.map((s) => (
              <li key={s.title}>
                <Link href={s.href} className="flex h-full gap-3 rounded-pw-12 border border-pw-line p-4 text-left hover:border-pw-ink3">
                  {isDone(s) ? (
                    <CircleCheck className="mt-0.5 size-5 flex-none text-pw-good" aria-hidden="true" />
                  ) : (
                    <s.icon className="mt-0.5 size-5 flex-none text-pw-accent" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-pw-ink">{s.title}</span>
                    <span className="block text-xs text-pw-ink2">{s.body}</span>
                  </span>
                  {isDone(s) && (
                    <Chip tone="good" className="self-start">
                      Done
                    </Chip>
                  )}
                </Link>
              </li>
            ))}
          </ul>
          <Link href={next.href} className={primaryAction}>
            {next.title}
          </Link>
        </EmptyContent>
      </Empty>
    </div>
  );
}
