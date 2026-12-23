import { amountsText, fmt, type Report } from "@prepwon/domain";
import { Building2, ChevronDown, ChevronRight, CircleHelp, ExternalLink, Hash, type LucideIcon, MessageCircle, MousePointerClick, Search, Star, ThumbsDown, Wrench } from "lucide-react";
import Link from "next/link";
import { CategoryTag } from "@/components/app/category-tag";
import { IconTitle } from "@/components/app/icon-title";
import { Chip, Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { ReportRunStatus } from "@/components/app/report-run";
import { LocalTime } from "@/components/app/local-time";
import { type BookedCall, platformName } from "@/lib/server/calls";
import { NEXT_STEP_QUESTION, type PracticeMisses } from "@/lib/practice";
import { type FactGroup, type FactGroupId, factGroups } from "@/lib/fact-groups";
import { CATEGORY_COLORS, categoryOf, LEVER_NAMES, NUMBER_NAMES } from "@/lib/levers";
import { hostOf, sourceHref, websiteHref } from "@/lib/source-link";
import { type TalkingPoint, talkingPoints } from "@/lib/talking-points";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Math.round(n));

/** Text that opens the page it was read on, at the quoted words. Plain text when there is no page. */
function Sourced({ source, quote, showHost = true, children }: { source: string | null | undefined; quote?: string | null; showHost?: boolean; children: React.ReactNode }) {
  const href = sourceHref(source, quote);
  if (!href) return <>{children}</>;
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" title={quote ? `“${quote}”` : undefined} className="group/source no-underline">
      <span className="group-hover/source:underline">{children}</span>{" "}
      <span className="text-xs whitespace-nowrap text-pw-ink3 underline">
        {showHost && hostOf(href)}
        <ExternalLink className="ml-0.5 inline size-3 align-[-1px]" aria-hidden="true" />
        {!showHost && <span className="sr-only">{hostOf(href)}</span>}
      </span>
    </a>
  );
}

/** The report's state in a chip. */
export function ReportChip({ call }: { call: BookedCall }) {
  const status = call.report?.status;
  if (status === "ready") return <Chip tone="good">Report Ready</Chip>;
  if (status === "incomplete") return <Chip tone="warn">Report Incomplete</Chip>;
  if (call.report?.stalled) return <Chip tone="warn">Report Stopped</Chip>;
  if (status === "researching") return <Chip tone="accent">Researching</Chip>;
  return <Chip>No Report Yet</Chip>;
}

/** The meeting bot's state in a chip. */
export function BotChip({ call }: { call: BookedCall }) {
  const bot = call.bot;
  if (call.cancelledAt) return <Chip tone="warn">Meeting Cancelled</Chip>;
  if (!bot || bot.status === "pending") return <Chip>Bot Not Scheduled</Chip>;
  if (bot.status === "scheduled" && call.over) return <Chip>Call Over</Chip>;
  if (bot.status === "scheduled")
    return (
      <Chip tone="live">
        {/* One span: a flex chip drops the space between text and an element. */}
        {bot.joinAt ? (
          <span>
            Bot Joins <LocalTime iso={bot.joinAt} withDate={false} />
          </span>
        ) : (
          "Bot Scheduled"
        )}
      </Chip>
    );
  if (bot.status === "no_bot") return <Chip>No Bot</Chip>;
  return <Chip tone="warn">Bot Failed</Chip>;
}

function value(v: Report["facts"][number]["value"]): string {
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
}

const POINT_CHIPS: Record<TalkingPoint["from"], { label: string; tone?: "accent" }> = {
  mix: { label: "Ask First" },
  limit: { label: "Staff Or Capacity" },
  business: { label: "From The Research", tone: "accent" },
  industry: { label: "Usual In Their Industry" },
};

const MISSED_CHIP = <Chip tone="warn">Missed In Practice</Chip>;

/** Puts what was missed first, keeping the order otherwise. */
const missedFirst = <T,>(list: T[], missed: (item: T) => boolean): T[] => [...list.filter(missed), ...list.filter((i) => !missed(i))];

/** What the signed-in user did not get in practice, with the question to ask for each. Nobody else sees it. */
function MissedPanel({ missed: m }: { missed: PracticeMisses }) {
  const rows = [
    ...(m.problem ? [{ name: "Their Problem", question: m.problem }] : []),
    ...m.numbers.map((n) => ({ name: LEVER_NAMES[n.lever], question: n.question })),
    ...(m.nextStep ? [{ name: "Next Step", question: NEXT_STEP_QUESTION }] : []),
  ];
  return (
    <Panel aria-labelledby="missed-title">
      <PanelHead
        id="missed-title"
        title="Missed In Practice"
        aside={m.from === "booking" ? "From your last practice of this call" : m.from === 1 ? "From your last practice call in this industry" : `From your last ${m.from} practice calls in this industry`}
      />
      <ul className="m-0 list-none gap-x-8 px-4 pb-2 sm:px-5 lg:columns-2">
        {rows.map((r) => (
          <li key={r.name} className="flex break-inside-avoid flex-col pb-2">
            <span className="text-sm font-bold text-pw-ink">{r.name}</span>
            <span className="text-[0.9375rem] text-pw-ink2">“{r.question}”</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const tabTrigger =
  "rounded-full px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap text-pw-ink2 data-[state=active]:bg-pw-hl data-[state=active]:text-pw-ink data-[state=active]:shadow-none";

/**
 * One booked call's pre-call report, as the booking workflow stored it, on one page. After The Call (outcome, notes,
 * follow-up) is the only other view, because it is used at another time.
 * `practice` offers a practice call until the meeting is over, when the page opens on `afterCall`. `actions` sits with the call's buttons.
 */
export function ReportView({
  call,
  practice = false,
  actions,
  missed = null,
  website: askWebsite,
  afterCall,
  lastCall,
}: {
  call: BookedCall;
  practice?: boolean;
  actions?: React.ReactNode;
  /** What the user missed in practice, marked until the meeting is over. */
  missed?: PracticeMisses | null;
  /** Asks for the business's website, when the report needs one. */
  website?: React.ReactNode;
  afterCall?: React.ReactNode;
  /** What the last call with this prospect settled; the report opens with it. */
  lastCall?: React.ReactNode;
}) {
  const report = call.report?.content ?? null;
  const platform = platformName(call.meetingUrl);
  const website = websiteHref(call.prospect.website ?? "");
  const title = report?.company.name || call.prospect.name;
  const joinable = !!call.meetingUrl && !call.over && !call.cancelledAt;
  const ahead = call.cancelledAt || call.over ? null : missed;
  const body = report ? <ReportBody report={report} missed={ahead} /> : <NoReport call={call} />;

  const buttons = (
    <div className="flex flex-wrap items-center gap-2">
      {call.bot?.status === "scheduled" && !call.over && (
        <Link href={`/app/live/${call.bot.callId}`} className={cn(primaryAction, "max-sm:px-2")}>
          Open Live Call
        </Link>
      )}
      {practice && !call.cancelledAt && !call.over && (
        <Link href={`/app/practice/${call.bookingId}`} className={cn(secondaryAction, "max-sm:px-2")}>
          Practice This Call
        </Link>
      )}
      {actions}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="m-0 font-serif text-[2rem] leading-tight font-medium break-words text-pw-ink">{title}</h1>
          <p className="m-0 text-sm break-words text-pw-ink2">
            {call.prospect.name}
            {call.prospect.email && <> · {call.prospect.email}</>}
            {call.prospect.website && (
              <>
                {" · "}
                {website ? (
                  <a href={website} target="_blank" rel="noreferrer noopener" className="underline">
                    {hostOf(website)}
                  </a>
                ) : (
                  call.prospect.website
                )}
              </>
            )}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {call.startsAt && (
              <Chip tone="accent">
                <span>
                  <LocalTime iso={call.startsAt} />
                  {platform && !joinable && <> · {platform}</>}
                </span>
              </Chip>
            )}
            {joinable && (
              <a href={call.meetingUrl!} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-xs font-bold text-pw-ink underline">
                Join {platform ?? "The Meeting"}
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            )}
            {/* The time beside it is when the bot joins, and a ready report is on the page: neither is said twice. */}
            {call.bot?.status === "scheduled" && !call.over && !call.cancelledAt ? <Chip tone="live">Bot Will Join</Chip> : <BotChip call={call} />}
            {call.report?.status !== "ready" && <ReportChip call={call} />}
          </div>
        </div>
        {!afterCall && buttons}
      </div>

      {askWebsite}

      <ReportRunStatus call={call} />

      {afterCall ? (
        <Tabs defaultValue={call.over || !report ? "after" : "report"} className="gap-4">
          {/* One row where it fits, so the buttons do not take a row of their own. */}
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <TabsList aria-label="Report" className="gap-1 rounded-full bg-pw-panel p-1 group-data-[orientation=horizontal]/tabs:h-auto">
              <TabsTrigger value="report" className={tabTrigger}>
                Report
              </TabsTrigger>
              <TabsTrigger value="after" className={tabTrigger}>
                After The Call
              </TabsTrigger>
            </TabsList>
            {buttons}
          </div>
          <TabsContent value="report" className="flex flex-col gap-4">
            {lastCall}
            {body}
          </TabsContent>
          <TabsContent value="after">{afterCall}</TabsContent>
        </Tabs>
      ) : (
        <>
          {lastCall}
          {body}
        </>
      )}
    </div>
  );
}

/** The report's parts, most used first: where to start, what to ask how they talk, then what the research read. */
function ReportBody({ report, missed }: { report: Report; missed: PracticeMisses | null }) {
  const points = talkingPoints(report);
  const groups = factGroups(report);
  const about = report.facts.find((f) => f.field === "company_description");
  const industry = report.facts.find((f) => f.field === "industry");
  const missedPoint = (t: TalkingPoint) => t.ask === missed?.problem;
  const missedNumber = (n: { lever: string }) => !!missed?.numbers.some((m) => m.lever === n.lever);
  const [firstPoints, morePoints] = fold(points, 5);
  return (
    <div className="flex flex-col gap-4">
      {missed && <MissedPanel missed={missed} />}
      {report.focus && <WhereToStart report={report} focus={report.focus} />}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel aria-labelledby="ask-title" className="flex min-w-0 flex-col">
          <PanelHead id="ask-title" title={<IconTitle icon={CircleHelp} badge="bg-pw-panel text-pw-ink2">Questions To Ask</IconTitle>} aside={points.length > 0 ? "In this order" : undefined} />
          {points.length === 0 ? (
            <p className="m-0 px-5 pb-4 text-sm text-pw-ink2">The research did not point to a problem. Ask the numbers and listen for one.</p>
          ) : (
            <ol aria-label="Questions To Ask" className="m-0 flex grow list-none flex-col px-4 pb-1 sm:px-5">
              {firstPoints.map((t) => (
                <Point key={t.ask} point={t} missed={missedPoint(t)} />
              ))}
            </ol>
          )}
          {morePoints.length > 0 && (
            <More label={`${morePoints.length} More Questions`}>
              <ol aria-label="More Questions" className="m-0 list-none p-0">
                {morePoints.map((t) => (
                  <Point key={t.ask} point={t} missed={missedPoint(t)} />
                ))}
              </ol>
            </More>
          )}
        </Panel>

        <Panel aria-labelledby="numbers-title" className="flex min-w-0 flex-col">
          <PanelHead id="numbers-title" title={<IconTitle icon={Hash} badge="bg-pw-panel text-pw-ink2">Numbers To Ask For</IconTitle>} />
          <ul className="m-0 flex grow list-none flex-col px-4 pb-1 sm:px-5">
            {report.numbersToAsk.length === 0 && <li className="py-2.5 text-sm text-pw-ink2">They gave you every number on an earlier call.</li>}
            {missedFirst(report.numbersToAsk, missedNumber).map((n) => (
              <li key={n.lever} className="grow border-t border-pw-line py-2.5 first:border-t-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-bold text-pw-ink">
                    <span className={cn("mr-2 inline-block size-2.5 rounded-full", CATEGORY_COLORS[categoryOf(n.lever)].fill)} aria-hidden="true" />
                    {NUMBER_NAMES[n.lever]}
                  </span>
                  {n.usual !== undefined && (
                    <span className="text-sm whitespace-nowrap text-pw-ink3">
                      {n.usual === null ? (
                        "Ask"
                      ) : (
                        <Sourced source={n.usualSource} showHost={false}>
                          Usual {fmt(n.lever, n.usual)}
                        </Sourced>
                      )}
                    </span>
                  )}
                </div>
                <p className="m-0 text-sm text-pw-ink2">
                  {missedNumber(n) && <span className="mr-2">{MISSED_CHIP}</span>}
                  {n.question}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {report.talk && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
          <Panel aria-labelledby="words-title">
            <PanelHead id="words-title" title={<IconTitle icon={MessageCircle} badge="bg-pw-panel text-pw-ink2">Words They Use</IconTitle>} />
            <dl className="m-0 gap-x-6 px-4 pb-3 text-sm sm:columns-2 sm:px-5">
              {report.talk.words.map((w) => (
                <div key={w.word} className="break-inside-avoid pb-1">
                  <dt className="inline font-bold text-pw-ink">{w.word}:</dt> <dd className="m-0 inline text-pw-ink2">{w.means}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel aria-labelledby="off-title">
            <PanelHead id="off-title" title={<IconTitle icon={ThumbsDown} badge="bg-red-500/15 text-red-800 dark:text-red-300">What Puts Them Off</IconTitle>} />
            <ul className="m-0 flex list-disc flex-col gap-1 pr-4 pb-4 pl-9 text-sm text-pw-ink2 sm:pr-5">
              {report.talk.putsOff.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </Panel>
        </div>
      )}

      <Panel aria-labelledby="business-title">
        <PanelHead id="business-title" title="The Business"
          aside={
            report.industry && (
              <Sourced source={industry?.source} quote={industry?.quote}>
                {report.industry}
              </Sourced>
            )
          }
        />
        <div className="flex flex-col gap-3 px-4 pb-4 sm:px-5">
          {report.company.description && (
            <p className="m-0 text-sm text-pw-ink2">
              <Sourced source={about?.source} quote={about?.quote}>
                {report.company.description}
              </Sourced>
            </p>
          )}
          {groups.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
              {groups.map((g, i) => (
                <FactBox key={g.id} group={g} questions={report.openQuestions} className={boxSpan(i, groups.length)} />
              ))}
            </div>
          )}
          {report.notes.map((n) => (
            <p key={n} className="m-0 text-sm text-pw-ink2">
              {n}
            </p>
          ))}
        </div>
      </Panel>
    </div>
  );
}

/** The first `n` to show and the rest to fold away; one left over is shown, since a fold would take its place. */
function fold<T>(items: T[], n: number): [T[], T[]] {
  return items.length <= n + 1 ? [items, []] : [items.slice(0, n), items.slice(n)];
}

/** The rest of a long list, closed until asked for. */
function More({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <details className={cn("group px-4 pb-3 sm:px-5", className)}>
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 border-t border-pw-line pt-2 text-sm font-bold text-pw-ink [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        {label}
      </summary>
      {children}
    </details>
  );
}

function Point({ point: t, missed }: { point: TalkingPoint; missed: boolean }) {
  return (
    <li className="grow border-t border-pw-line py-3 first:border-t-0">
      <p className="m-0 font-serif text-lg leading-snug text-pw-ink">“{t.ask}”</p>
      <p className="m-0 mt-1 text-sm text-pw-ink2">
        <Chip tone={POINT_CHIPS[t.from].tone} className="mr-2">
          {POINT_CHIPS[t.from].label}
        </Chip>
        {missed && <span className="mr-2">{MISSED_CHIP}</span>}
        {t.proof && <CategoryTag of={t.proof.lever} className="mr-2" />}
        {t.why}
      </p>
      {t.proof && (
        <p className="m-0 mt-1 text-xs break-words text-pw-ink3">
          <Sourced source={t.proof.source} quote={t.proof.quote}>
            “{t.proof.quote}”
          </Sourced>
        </p>
      )}
    </li>
  );
}

/** Each category's icon and colours. The two in a lever's colour are what that lever is about: leads and conversion. */
const BOXES: Record<FactGroupId, { icon: LucideIcon; badge: string; box: string }> = {
  company: { icon: Building2, badge: "bg-slate-500/20 text-slate-800 dark:text-slate-200", box: "border-slate-500/50 bg-slate-500/8" },
  found: { icon: Search, badge: CATEGORY_COLORS.leads.tag, box: "border-sky-500/50 bg-sky-500/8" },
  website: { icon: MousePointerClick, badge: CATEGORY_COLORS.conv.tag, box: "border-violet-500/50 bg-violet-500/8" },
  reviews: { icon: Star, badge: "bg-orange-500/15 text-orange-800 dark:text-orange-300", box: "border-orange-500/50 bg-orange-500/8" },
  tools: { icon: Wrench, badge: "bg-teal-500/15 text-teal-800 dark:text-teal-300", box: "border-teal-500/50 bg-teal-500/8" },
};

/** Widths that fill every row: two a row on a tablet, three on a desktop, and the last row shared out evenly. */
function boxSpan(i: number, count: number): string {
  const tablet = count % 2 === 1 && i === 0 ? "sm:col-span-2" : "";
  const perRow = count === 4 ? 2 : i < 3 ? Math.min(count, 3) : count - 3;
  return cn(tablet, { 1: "xl:col-span-6", 2: "xl:col-span-3", 3: "xl:col-span-2" }[perRow]);
}

/** One category of what the research read, each fact opening the page it came from. The rest open beside the page, which stays as it is. */
function FactBox({ group: g, questions = [], className }: { group: FactGroup; questions?: Report["openQuestions"]; className?: string }) {
  const { icon, badge, box } = BOXES[g.id];
  const [first, more] = fold(g.facts, 2);
  return (
    <section aria-labelledby={`facts-${g.id}`} className={cn("min-w-0 rounded-pw-10 border px-4 py-3", box, className)}>
      <h3 id={`facts-${g.id}`} className="m-0 mb-2 text-sm font-extrabold text-pw-ink">
        <IconTitle icon={icon} badge={badge}>
          {g.title}
        </IconTitle>
      </h3>
      <Facts facts={first} />
      {more.length > 0 && (
        <Sheet>
          <SheetTrigger className="mt-1 flex min-h-10 w-fit cursor-pointer items-center gap-1.5 text-sm font-bold text-pw-ink hover:underline">
            {more.length} More
            <ChevronRight className="size-4" aria-hidden="true" />
          </SheetTrigger>
          <SheetContent aria-describedby={undefined} className="scrollbar-hide w-full gap-4 overflow-y-auto border-pw-line bg-pw-surface p-5 text-pw-ink sm:max-w-[28rem]">
            <SheetTitle className="pr-8 text-pw-ink">
              <IconTitle icon={icon} badge={badge}>
                {g.title}
              </IconTitle>
            </SheetTitle>
            <Facts facts={g.facts} className="gap-3" />
            {g.missing.length > 0 && (
              <div className="border-t border-pw-line pt-4 text-sm">
                <h3 className="m-0 font-bold text-pw-ink">Not Found, So Ask</h3>
                <ul className="m-0 mt-1 list-none p-0 text-pw-ink2">
                  {g.missing.map((label) => (
                    <li key={label} className="py-1">
                      <b className="text-pw-ink">{label}:</b> {questions.find((q) => q.label === label)?.question ?? "Ask on the call."}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </SheetContent>
        </Sheet>
      )}
      {g.missing.length > 0 && (
        <p className="m-0 mt-1 text-sm text-pw-ink2">
          <b className="text-pw-ink">Not Found:</b> {g.missing.join(", ")}. Ask on the call.
        </p>
      )}
    </section>
  );
}

function Facts({ facts, className }: { facts: Report["facts"]; className?: string }) {
  return (
    <dl className={cn("m-0 flex flex-col gap-1.5 text-sm break-words", className)}>
      {facts.map((f) => (
        <div key={f.field}>
          <dt className="inline font-bold text-pw-ink">{f.label}:</dt>{" "}
          <dd className="m-0 inline text-pw-ink2">
            <Sourced source={f.source} quote={f.quote}>
              {value(f.value)}
            </Sourced>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The part of the business to start with, beside the org's services that work on it. */
function WhereToStart({ report, focus }: { report: Report; focus: NonNullable<Report["focus"]> }) {
  const playbook = `${focus.playbook} playbook${report.variant ? `, ${report.variant}` : ""}`;
  return (
    <section aria-labelledby="focus-title" className="grid gap-x-8 gap-y-4 rounded-pw-14 bg-[#3b426d] px-5 py-4 text-[#fbf6ee] md:grid-cols-2">
      <div>
        <h2 id="focus-title" className="m-0 text-sm font-bold text-[#f2b89a]">
          Where To Start
        </h2>
        <p className="m-0 flex items-center gap-2 font-serif text-2xl leading-tight font-medium">
          <span className={cn("size-3 flex-none rounded-full ring-2 ring-white/70", CATEGORY_COLORS[focus.lever].fill)} aria-hidden="true" />
          {focus.name}
        </p>
        <p className="m-0 mt-1 text-sm text-[#e9e2f2]">
          {focus.gain === null
            ? `From your ${playbook}. Some usual numbers are not published, so ask for theirs to see what a lift here adds.`
            : `With the usual numbers in your ${playbook}, a 10% lift here adds about ${money(focus.gain)} a year. It is an estimate: confirm their numbers on the call.`}
        </p>
      </div>
      <div>
        <h3 className="m-0 text-sm font-bold text-[#f2b89a]">Your Services That Work On It</h3>
        {report.fixes.length === 0 ? (
          <p className="m-0 mt-1 text-sm text-[#e9e2f2]">
            None yet. Add one in{" "}
            <Link href="/app/playbooks" className="font-bold underline">
              Playbooks
            </Link>
            .
          </p>
        ) : (
          <ul className="m-0 mt-1 list-none p-0">
            {report.fixes.map((f) => (
              <li key={f.id} className="flex items-baseline justify-between gap-3 py-0.5 text-sm">
                <span className="font-semibold">{f.name}</span>
                <span className="text-[#e9e2f2] tabular-nums">{amountsText(f, "No Price Set")}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function NoReport({ call }: { call: BookedCall }) {
  return (
    <div className="flex flex-col gap-4">
      {call.report?.status !== "researching" && <p className="m-0 text-[0.9375rem] text-pw-ink2">This booking has no report yet.</p>}
    </div>
  );
}
