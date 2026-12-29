import { amountsText, basisText, CONFIRM_KEYS, type Confirmed, type Estimate, type Example, fmt, type FormAnswer, type LastCall, type Lever, likelyIn, rangeText, type Report, usualText, WORKSHEET_NAMES, type WorksheetRow, worthText } from "@prepwon/domain";
import { Building2, ChevronRight, ClipboardList, CircleHelp, ExternalLink, Hash, History, type LucideIcon, MessageCircle, MessageCircleQuestionMark, Mic, MousePointerClick, Phone, Search, Sparkles, Star, Trophy, Wrench } from "lucide-react";
import Link from "next/link";
import { BetterVersion } from "@/components/better-version";
import { CategoryTag } from "@/components/app/category-tag";
import { ConfirmPlan } from "@/components/app/confirm-plan";
import { IconTitle } from "@/components/app/icon-title";
import { LastCallDetails } from "@/components/app/last-call";
import { Chip, Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { ReportRunStatus } from "@/components/app/report-run";
import { LocalTime } from "@/components/app/local-time";
import { SidePanel } from "@/components/app/side-panel";
import { type BookedCall, platformName } from "@/lib/server/calls";
import { NEXT_STEP_QUESTION, type PracticeMisses } from "@/lib/practice";
import { type FactGroup, type FactGroupId, factGroups } from "@/lib/fact-groups";
import { CATEGORY_COLORS, categoryOf, LEVER_NAMES, NUMBER_NAMES, rowCategory } from "@/lib/levers";
import { hostOf, sourceHref, websiteHref } from "@/lib/source-link";
import { type TalkingPoint, talkingPoints } from "@/lib/talking-points";
import { cn } from "@/lib/utils";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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
  if (call.recordBy) return <Chip>{call.recordBy === "computer" ? "On A Computer" : "Not Recorded"}</Chip>;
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
  decider: { label: "Who Decides" },
  tried: { label: "Once They Name A Problem" },
  business: { label: "From The Research", tone: "accent" },
  industry: { label: "Usual In Their Industry" },
};

const MISSED_CHIP = <Chip tone="warn">Missed In Practice</Chip>;

/** Puts what was missed first, keeping the order otherwise. */
const missedFirst = <T,>(list: T[], missed: (item: T) => boolean): T[] => [...list.filter(missed), ...list.filter((i) => !missed(i))];

/** What the signed-in user did not get in practice, with the question to ask for each. Nobody else sees it. */
function missedRows(m: PracticeMisses): { name: string; question: string }[] {
  return [
    ...(m.problem ? [{ name: "Their Problem", question: m.problem }] : []),
    ...m.numbers.map((n) => ({ name: LEVER_NAMES[n.lever], question: n.question })),
    ...(m.nextStep ? [{ name: "Next Step", question: NEXT_STEP_QUESTION }] : []),
  ];
}

/** A part of the report that opens beside the page: its icon, its name and what is in it in a line or two. */
function PartTile({ icon, badge, title, line, children }: { icon: LucideIcon; badge: string; title: string; line: React.ReactNode; children: React.ReactNode }) {
  const Icon = icon;
  return (
    <SidePanel
      title={
        <IconTitle icon={icon} badge={badge}>
          {title}
        </IconTitle>
      }
      trigger={
        <button type="button" className="group/part flex min-w-0 cursor-pointer items-center gap-3 rounded-pw-14 border border-pw-line bg-pw-surface px-4 py-3 text-left transition-colors hover:border-pw-ink3 xl:group-data-many/tiles:flex-col xl:group-data-many/tiles:gap-1.5 xl:group-data-many/tiles:px-2 xl:group-data-many/tiles:py-2.5 xl:group-data-many/tiles:text-center">
          <span className={cn("inline-flex size-9 flex-none items-center justify-center rounded-pw-8", badge)}>
            <Icon className="size-4.5" aria-hidden="true" />
          </span>
          <span className="flex min-w-0 grow flex-col xl:group-data-many/tiles:justify-center">
            <span className="text-[0.9375rem] font-bold text-pw-ink xl:group-data-many/tiles:text-sm">{title}</span>
            <span className="truncate text-sm text-pw-ink2 xl:group-data-many/tiles:hidden">{line}</span>
          </span>
          <ChevronRight className="size-4 flex-none text-pw-ink3 transition-transform group-hover/part:translate-x-0.5 xl:group-data-many/tiles:hidden" aria-hidden="true" />
        </button>
      }
    >
      {children}
    </SidePanel>
  );
}

/** Tiles in one even row, or in even rows on a narrower screen. Past four, a wide screen shows only icons and names, so they still take one row. */
const TILE_COLUMNS = ["max-w-[28rem]", "sm:grid-cols-2", "lg:grid-cols-3", "sm:grid-cols-2 xl:grid-cols-4", "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5", "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6", "sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7", "sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8", "sm:grid-cols-3 xl:grid-cols-9"];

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
  example = null,
  last,
  confirmed,
  wrote = [],
}: {
  call: BookedCall;
  practice?: boolean;
  actions?: React.ReactNode;
  /** What the user missed in practice, marked until the meeting is over. */
  missed?: PracticeMisses | null;
  /** Asks for the business's website, when the report needs one. */
  website?: React.ReactNode;
  afterCall?: React.ReactNode;
  /** What the last call with this prospect settled. */
  last?: LastCall | null;
  /** What the rep confirmed by phone before the call. Left out: no plan for that call shows. */
  confirmed?: Confirmed;
  /** One finished job in their industry to mention, with whose work it was. */
  example?: Example | null;
  /** What the prospect wrote on the booking form. */
  wrote?: FormAnswer[];
}) {
  const report = call.report?.content ?? null;
  const platform = platformName(call.meetingUrl);
  const website = websiteHref(call.prospect.website ?? "");
  const title = report?.company.name || call.prospect.name;
  const joinable = !!call.meetingUrl && !call.over && !call.cancelledAt;
  const ahead = call.cancelledAt || call.over ? null : missed;
  // The phone call comes before the meeting. After it, only what was saved is worth opening.
  const confirm = confirmed && !call.cancelledAt && (!call.over || confirmed.ticked.length > 0) && (
    <PartTile key="confirm" icon={Phone} badge="bg-teal-500/15 text-teal-800 dark:text-teal-300" title="Confirmation Call" line={confirmed.ticked.length ? `${confirmed.ticked.length} of ${CONFIRM_KEYS.length} confirmed` : "Ten minutes by phone before the meeting"}>
      <ConfirmPlan bookingId={call.bookingId} confirmed={confirmed} />
    </PartTile>
  );
  const written = wrote.length > 0 && (
    <PartTile key="wrote" icon={ClipboardList} badge="bg-lime-500/15 text-lime-800 dark:text-lime-300" title="What They Wrote" line={wrote[0]!.answer}>
      <p className="m-0 text-sm text-pw-ink2">Their own words, from the booking form.</p>
      <dl aria-label="What They Wrote" className="m-0 flex flex-col gap-4">
        {wrote.map((a, i) => (
          <div key={i} className="flex flex-col gap-1 border-t border-pw-line pt-4 first:border-t-0 first:pt-0">
            <dt className="text-sm font-bold break-words text-pw-ink">{a.question}</dt>
            <dd className="m-0 text-[0.9375rem] break-words whitespace-pre-line text-pw-ink2">{a.answer}</dd>
          </div>
        ))}
      </dl>
    </PartTile>
  );
  const early = [written, confirm].filter(Boolean);
  const body = report ? <ReportBody report={report} written={written} confirm={confirm} missed={ahead} last={last ?? null} example={example} /> : (
    <>
      <NoReport call={call} />
      {early.length > 0 && <div className={cn("grid gap-3", TILE_COLUMNS[early.length - 1])}>{early}</div>}
    </>
  );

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
            {body}
          </TabsContent>
          <TabsContent value="after">{afterCall}</TabsContent>
        </Tabs>
      ) : (
        body
      )}
    </div>
  );
}

/**
 * What a rep needs on the call fits one screen: where to start, what to ask, which numbers to get. Why to ask something and
 * where it was read open on a tap; who they are, how they talk and what came before open beside the page.
 */
function ReportBody({ report, written, confirm, missed, last, example }: { report: Report; written: React.ReactNode; confirm: React.ReactNode; missed: PracticeMisses | null; last: LastCall | null; example: Example | null }) {
  const points = talkingPoints(report);
  const missedPoint = (t: TalkingPoint) => t.ask === missed?.problem;
  // Who buys is asked stage by stage, so a missed conversion is the last of them.
  const missedNumber = (n: { key: string }) => !!missed?.numbers.some((m) => m.lever === n.key || (m.lever === "conv" && n.key === "closed"));
  // Services in rows of their own take the room of a few questions and numbers, so the page still fits a laptop.
  const tall = !!report.focus && report.fixes.length > 1;
  const [firstNumbers, moreNumbers] = fold(missedFirst(numberRows(report), missedNumber), tall ? 4 : 7);
  const [firstPoints, morePoints] = fold(missedFirst(points, missedPoint), tall ? 3 : 5);
  const likely = likelyIn(report);
  const toGet = missed ? missedRows(missed) : [];
  const tiles = [
    written,
    confirm,
    last && (
      <PartTile key="last" icon={History} badge="bg-amber-500/15 text-amber-800 dark:text-amber-300" title="Last Call" line={last.goal ?? last.agreed[0] ?? "What was settled"}>
        <LastCallDetails last={last} />
      </PartTile>
    ),
    <PartTile key="business" icon={Building2} badge="bg-sky-500/15 text-sky-800 dark:text-sky-300" title="The Business" line={report.company.description || report.industry || "What the research found"}>
      <Business report={report} />
    </PartTile>,
    report.talk && (
      <PartTile key="talk" icon={MessageCircle} badge="bg-emerald-500/15 text-emerald-800 dark:text-emerald-300" title="How They Talk" line="Words they use and what puts them off">
        <Talk talk={report.talk} />
      </PartTile>
    ),
    likely.length > 0 && (
      <PartTile key="likely" icon={MessageCircleQuestionMark} badge="bg-violet-500/15 text-violet-800 dark:text-violet-300" title="Likely Pushback" line={likely.map((p) => p.name).join(" · ")}>
        <p className="m-0 text-sm text-pw-ink2">Settle these early, before you name a price.</p>
        <ul aria-label="Likely Pushback" className="m-0 flex list-none flex-col gap-4 p-0">
          {likely.map((p) => (
            <li key={p.kind} className="flex flex-col gap-1.5 border-t border-pw-line pt-4 first:border-t-0 first:pt-0">
              <h3 className="m-0 text-sm font-bold text-pw-ink">{p.name}</h3>
              <p className="m-0 text-sm break-words text-pw-ink2">{p.why}</p>
              <p className="m-0 text-sm text-pw-ink2">
                Ask early: <span className="font-serif text-lg leading-snug text-pw-ink">“{p.early}”</span>
              </p>
            </li>
          ))}
        </ul>
      </PartTile>
    ),
    // With a place to start, it sits beside the services that work on it.
    report.better && !report.focus && (
      <PartTile key="better" icon={Sparkles} badge="bg-rose-500/15 text-rose-800 dark:text-rose-300" title="Example To Show" line={report.better.service}>
        <ExampleToShow better={report.better} />
      </PartTile>
    ),
    example && (
      <PartTile key="example" icon={Trophy} badge="bg-indigo-500/15 text-indigo-800 dark:text-indigo-300" title="Proof To Mention" line={`${example.business}: ${example.result}`}>
        <p className="m-0 font-serif text-xl leading-snug text-pw-ink">{example.result}</p>
        <div className="text-[0.9375rem]">
          <p className="m-0 font-bold text-pw-ink">{example.business}</p>
          <p className="m-0 mt-1 text-pw-ink2">{example.did}</p>
        </div>
        <p className="m-0 border-t border-pw-line pt-4 text-sm text-pw-ink2">
          {example.own ? "Your own work." : `Published by ${example.publisher}. This is someone else’s work, so say so when you mention it.`}{" "}
          {example.url && (
            <a href={example.url} target="_blank" rel="noreferrer noopener" className="font-bold text-pw-accent underline underline-offset-4">
              Read The Case Study
            </a>
          )}
        </p>
      </PartTile>
    ),
    missed && (
      <PartTile key="missed" icon={Mic} badge="bg-pw-warn-bg text-pw-warn" title="Missed In Practice" line={`${toGet.length} ${toGet.length === 1 ? "thing" : "things"} to get this time`}>
        <p className="m-0 text-sm text-pw-ink2">
          {missed.from === "booking" ? "From your last practice of this call." : missed.from === 1 ? "From your last practice call in this industry." : `From your last ${missed.from} practice calls in this industry.`}
        </p>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {toGet.map((r) => (
            <li key={r.name} className="flex flex-col">
              <span className="text-sm font-bold text-pw-ink">{r.name}</span>
              <span className="text-[0.9375rem] text-pw-ink2">“{r.question}”</span>
            </li>
          ))}
        </ul>
      </PartTile>
    ),
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-4">
      <div data-many={tiles.length > 4 || undefined} className={cn("group/tiles grid gap-3", TILE_COLUMNS[tiles.length - 1])}>
        {tiles}
      </div>
      {report.focus && <WhereToStart report={report} focus={report.focus} />}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel aria-labelledby="ask-title" className="flex min-w-0 flex-col">
          <PanelHead id="ask-title" title={<IconTitle icon={CircleHelp} badge="bg-pw-panel text-pw-ink2">Questions To Ask</IconTitle>} aside={points.length > 0 ? "Tap one to see why" : undefined} />
          {points.length === 0 ? (
            <p className="m-0 px-5 pb-4 text-sm text-pw-ink2">The research did not point to a problem. Ask the numbers and listen for one.</p>
          ) : (
            <Accordion type="single" collapsible asChild>
              <ol aria-label="Questions To Ask" className="m-0 flex grow list-none flex-col px-4 pb-1 sm:px-5">
                {firstPoints.map((t) => (
                  <Point key={t.ask} point={t} missed={missedPoint(t)} />
                ))}
              </ol>
            </Accordion>
          )}
          {morePoints.length > 0 && (
            <SidePanel
              title="More Questions"
              trigger={
                <button type="button" className="mx-4 flex min-h-11 cursor-pointer items-center gap-1.5 border-t border-pw-line text-sm font-bold text-pw-ink hover:underline sm:mx-5">
                  {morePoints.length} More Questions
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              }
            >
              <ol aria-label="More Questions" className="m-0 flex list-none flex-col gap-4 p-0">
                {morePoints.map((t) => (
                  <li key={t.ask} className="flex flex-col gap-1.5 border-t border-pw-line pt-4 first:border-t-0 first:pt-0">
                    <p className="m-0 font-serif text-lg leading-snug text-pw-ink">“{t.ask}”</p>
                    <PointWhy point={t} />
                  </li>
                ))}
              </ol>
            </SidePanel>
          )}
        </Panel>

        <Panel aria-labelledby="numbers-title" className="flex min-w-0 flex-col">
          <PanelHead id="numbers-title" title={<IconTitle icon={Hash} badge="bg-pw-panel text-pw-ink2">Numbers To Confirm</IconTitle>} aside={report.worksheet ? "Usual, not theirs" : undefined} />
          {firstNumbers.length === 0 && <p className="m-0 px-5 pb-4 text-sm text-pw-ink2">They gave you every number on an earlier call.</p>}
          <NumberList label="Numbers To Confirm" rows={firstNumbers} missed={missedNumber} className="grow px-4 pb-1 sm:px-5" />
          {moreNumbers.length > 0 && (
            <SidePanel
              title="More Numbers"
              trigger={
                <button type="button" className="mx-4 flex min-h-11 cursor-pointer items-center gap-1.5 border-t border-pw-line text-sm font-bold text-pw-ink hover:underline sm:mx-5">
                  {moreNumbers.length} More Numbers
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              }
            >
              <NumberList label="More Numbers" rows={moreNumbers} missed={missedNumber} />
            </SidePanel>
          )}
        </Panel>
      </div>
    </div>
  );
}

const row = "flex grow flex-col justify-center border-t border-b-0 border-pw-line first:border-t-0";
const rowTrigger = "cursor-pointer items-center rounded-none hover:no-underline";

interface NumberRow {
  key: string;
  name: string;
  category: Lever;
  question: string;
  /** Beside the name, before the row is opened. */
  usual: string | null;
  detail: React.ReactNode;
}

/** The numbers to confirm. A report from before the worksheet has only what it stored. */
function numberRows(report: Report): NumberRow[] {
  if (report.worksheet)
    return report.worksheet.rows.map((r) => ({ key: r.key, name: WORKSHEET_NAMES[r.key], category: rowCategory(r.key), question: r.question, usual: r.usual && rangeText(r.key, r.usual), detail: <RowDetail row={r} /> }));
  return (report.numbersToAsk ?? []).map((n) => ({
    key: n.lever,
    name: NUMBER_NAMES[n.lever],
    category: categoryOf(n.lever),
    question: n.question,
    usual: null,
    detail: n.usual !== undefined && <p className="m-0 text-pw-ink3">{n.usual === null ? NOT_PUBLISHED : <Sourced source={n.usualSource} showHost={false}>Usual {fmt(n.lever, n.usual)}</Sourced>}</p>,
  }));
}

const NOT_PUBLISHED = "Nobody publishes a usual number.";

/** Where an estimate comes from, each page a link. */
function Basis({ of }: { of: Estimate }) {
  if (of.basis !== "library") return <>{basisText(of)}</>;
  return of.sources.map((s, i) => (
    <span key={s.url}>
      {i > 0 && "; "}
      <Sourced source={s.url} showHost={false}>
        {s.label}
      </Sourced>
    </span>
  ));
}

/** What is usual, who was measured and where, then what each kind of work sells for and what the research saw. */
function RowDetail({ row: r }: { row: WorksheetRow }) {
  return (
    <>
      <p className="m-0 text-pw-ink3">
        {r.usual ? (
          <>
            Usual {usualText(r)}. {r.who && `${r.who}. `}
            <Basis of={r.usual} />
          </>
        ) : (
          NOT_PUBLISHED
        )}
      </p>
      {r.prices && (
        <ul className="m-0 list-none p-0 text-pw-ink3">
          {r.prices.map((p) => (
            <li key={p.name}>
              <b className="text-pw-ink2">{p.name}:</b>{" "}
              <Sourced source={p.source.url} showHost={false}>
                {rangeText("sale", p)}
              </Sourced>
            </li>
          ))}
        </ul>
      )}
      {r.seen?.map((x) => (
        <p key={x.text} className="m-0 text-pw-ink3">
          <Sourced source={x.source} showHost={false}>
            {x.text}
          </Sourced>
        </p>
      ))}
    </>
  );
}

function NumberList({ label, rows, missed, className }: { label: string; rows: NumberRow[]; missed: (n: NumberRow) => boolean; className?: string }) {
  return (
    <Accordion type="single" collapsible asChild>
      <ul aria-label={label} className={cn("m-0 flex list-none flex-col p-0", className)}>
        {rows.map((n) => (
          <AccordionItem key={n.key} value={n.key} asChild>
            <li className={row}>
              <AccordionTrigger className={cn(rowTrigger, "py-2.5")}>
                <span className="flex min-w-0 grow flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold text-pw-ink">
                  <span className={cn("size-2.5 flex-none rounded-full", CATEGORY_COLORS[n.category].fill)} aria-hidden="true" />
                  {n.name}
                  {missed(n) && <Chip tone="warn">Missed</Chip>}
                  {n.usual && <span className="ml-auto font-normal text-pw-ink3 tabular-nums">{n.usual}</span>}
                </span>
              </AccordionTrigger>
              <AccordionContent className="flex flex-col gap-1 pb-3 text-pw-ink2">
                <p className="m-0">“{n.question}”</p>
                {n.detail}
              </AccordionContent>
            </li>
          </AccordionItem>
        ))}
      </ul>
    </Accordion>
  );
}

/** What the research read about the business, by category, each fact opening the page it came from. */
function Business({ report }: { report: Report }) {
  const about = report.facts.find((f) => f.field === "company_description");
  const industry = report.facts.find((f) => f.field === "industry");
  return (
    <>
      {report.industry && (
        <p className="m-0 text-sm font-bold text-pw-ink">
          <Sourced source={industry?.source} quote={industry?.quote}>
            {report.industry}
          </Sourced>
        </p>
      )}
      {report.company.description && (
        <p className="m-0 text-sm text-pw-ink2">
          <Sourced source={about?.source} quote={about?.quote}>
            {report.company.description}
          </Sourced>
        </p>
      )}
      {factGroups(report).map((g) => (
        <FactBox key={g.id} group={g} questions={report.openQuestions} />
      ))}
      {report.notes.map((n) => (
        <p key={n} className="m-0 text-sm text-pw-ink2">
          {n}
        </p>
      ))}
    </>
  );
}

function Talk({ talk }: { talk: NonNullable<Report["talk"]> }) {
  return (
    <>
      <section aria-labelledby="words-title">
        <h3 id="words-title" className="m-0 mb-2 text-sm font-extrabold text-pw-ink">
          Words They Use
        </h3>
        <dl className="m-0 flex flex-col gap-1.5 text-sm">
          {talk.words.map((w) => (
            <div key={w.word}>
              <dt className="inline font-bold text-pw-ink">{w.word}:</dt> <dd className="m-0 inline text-pw-ink2">{w.means}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="off-title" className="border-t border-pw-line pt-4">
        <h3 id="off-title" className="m-0 mb-2 text-sm font-extrabold text-pw-ink">
          What Puts Them Off
        </h3>
        <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-sm text-pw-ink2">
          {talk.putsOff.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>
    </>
  );
}

/** The first `n` to show and the rest to fold away; one left over is shown, since a fold would take its place. */
function fold<T>(items: T[], n: number): [T[], T[]] {
  return items.length <= n + 1 ? [items, []] : [items.slice(0, n), items.slice(n)];
}

/** One question; why to ask it and what it rests on open under it. */
function Point({ point: t, missed }: { point: TalkingPoint; missed: boolean }) {
  return (
    <AccordionItem value={t.ask} asChild>
      <li className={row}>
        <AccordionTrigger className={cn(rowTrigger, "py-3")}>
          <span className="flex min-w-0 grow flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span className="font-serif text-lg leading-snug font-normal text-pw-ink">“{t.ask}”</span>
            {missed && MISSED_CHIP}
          </span>
        </AccordionTrigger>
        <AccordionContent className="flex flex-col gap-1.5 pb-3">
          <PointWhy point={t} />
        </AccordionContent>
      </li>
    </AccordionItem>
  );
}

function PointWhy({ point: t }: { point: TalkingPoint }) {
  return (
    <>
      <p className="m-0 text-sm text-pw-ink2">
        <Chip tone={POINT_CHIPS[t.from].tone} className="mr-2">
          {POINT_CHIPS[t.from].label}
        </Chip>
        {t.proof && <CategoryTag of={t.proof.lever} className="mr-2" />}
        {t.why}
      </p>
      {t.proof && (
        <p className="m-0 text-xs break-words text-pw-ink3">
          <Sourced source={t.proof.source} quote={t.proof.quote}>
            “{t.proof.quote}”
          </Sourced>
        </p>
      )}
    </>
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

/** One category of what the research read, and what to ask for the parts it did not find. */
function FactBox({ group: g, questions = [] }: { group: FactGroup; questions?: Report["openQuestions"] }) {
  const { icon, badge, box } = BOXES[g.id];
  return (
    <section aria-labelledby={`facts-${g.id}`} className={cn("flex min-w-0 flex-col gap-2 rounded-pw-10 border px-4 py-3", box)}>
      <h3 id={`facts-${g.id}`} className="m-0 text-sm font-extrabold text-pw-ink">
        <IconTitle icon={icon} badge={badge}>
          {g.title}
        </IconTitle>
      </h3>
      {g.facts.length > 0 && <Facts facts={g.facts} />}
      {g.missing.length > 0 && (
        <div className="text-sm">
          <h4 className="m-0 font-bold text-pw-ink">Not Found, So Ask</h4>
          <ul className="m-0 list-none p-0 text-pw-ink2">
            {g.missing.map((label) => (
              <li key={label} className="pt-1">
                <b className="text-pw-ink">{label}:</b> {questions.find((q) => q.label === label)?.question ?? "Ask on the call."}
              </li>
            ))}
          </ul>
        </div>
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

/** What the prospect sees when the rep shows it, to look at before the call. */
function ExampleToShow({ better }: { better: NonNullable<Report["better"]> }) {
  return (
    <>
      <p className="m-0 text-sm text-pw-ink2">On the call, Show Them The Example puts this on their screen.</p>
      <BetterVersion better={better} heading="h3" />
    </>
  );
}

/** Why the report starts there. */
function startReason({ focus, problems }: Report): string {
  if (focus?.from === "problems") return `${problems.length === 1 ? "The likely problem points" : "The likely problems point"} here. Confirm it before you talk about a fix.`;
  return "Usually the weakest part, on published numbers. Ask about theirs first.";
}

/** Columns that keep each number of services in full rows. Four or five stand in one row, so their price goes under the name. */
const SERVICE_COLUMNS: Record<number, string> = {
  2: "@lg:grid-cols-2",
  3: "@lg:grid-cols-2 @3xl:grid-cols-3",
  4: "@lg:grid-cols-2 @4xl:grid-cols-4",
  5: "@lg:grid-cols-2 @3xl:grid-cols-3 @5xl:grid-cols-5",
  6: "@lg:grid-cols-2 @3xl:grid-cols-3",
};
/** The first row: where to look, then what stands beside it. */
const BAND_COLUMNS = ["", "@2xl:grid-cols-2", "@2xl:grid-cols-[1.6fr_1fr_1fr]", "@2xl:grid-cols-2 @5xl:grid-cols-[1.1fr_1fr_1fr_1fr] @2xl:@max-5xl:*:nth-3:border-l-0 @2xl:@max-5xl:*:nth-3:pl-0"];
const serviceTile = "flex min-w-0 rounded-pw-10 bg-white/10 px-3.5 py-2 text-left text-sm";
const bandLabel = "m-0 text-sm font-bold text-[#f2b89a]";
const bandStat = "min-w-0 @max-2xl:border-t @max-2xl:border-white/20 @max-2xl:pt-3 @2xl:border-l @2xl:border-white/20 @2xl:pl-6";
const bandValue = "m-0 font-serif text-[1.375rem] leading-tight font-medium break-words tabular-nums";

/** Narrow, a stat is a row with its name on one side and how much on the other. Wide, it is a column. */
const statRow = "m-0 flex flex-wrap items-baseline justify-between gap-x-4 @2xl:block";

/** One number or service of the band: what it is, how much, and what that rests on. */
function BandStat({ name, value, note, wide = true }: { name: string; value: string; note?: string; /** The note has a line of its own. */ wide?: boolean }) {
  return (
    <>
      <dt className={bandLabel}>{name}</dt>
      <dd className={bandValue}>{value}</dd>
      {note && <dd className={cn("m-0 mt-1 line-clamp-2 text-sm text-[#e9e2f2]", wide && "w-full")}>{note}</dd>}
    </>
  );
}

/**
 * The part of the business to look at first, what an enquiry and a customer are usually worth, and the org's services that work on it.
 * One service stands beside the numbers. More go in full rows under them, six at most, with the rest a press away, so no part is taller than the one next to it.
 */
function WhereToStart({ report, focus }: { report: Report; focus: NonNullable<Report["focus"]> }) {
  const sheet = report.worksheet;
  const worth = sheet
    ? [
        { name: "One Enquiry", of: sheet.enquiryValue },
        { name: sheet.customerValue?.firstYear ? "One Customer, First Year" : "One Customer", of: sheet.customerValue },
      ]
    : [];
  const { fixes, better } = report;
  const few = fixes.length < 2;
  const shown = fixes.length > 6 ? fixes.slice(0, 5) : fixes;
  const stacked = fixes.length === 4 || fixes.length === 5;
  const example = better && (
    <SidePanel
      title={
        <IconTitle icon={Sparkles} badge="bg-rose-500/15 text-rose-800 dark:text-rose-300">
          Example To Show
        </IconTitle>
      }
      trigger={
        <button type="button" className="inline-flex cursor-pointer items-center gap-1 text-sm font-bold underline underline-offset-4">
          See The Example To Show
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      }
    >
      <ExampleToShow better={better} />
    </SidePanel>
  );
  return (
    <section aria-labelledby="focus-title" className="@container rounded-pw-14 bg-[#3b426d] px-5 py-4 text-[#fbf6ee]">
      <div className={cn("grid grid-cols-1 gap-x-6 gap-y-3", BAND_COLUMNS[worth.length + (few ? 1 : 0)])}>
        <div className={cn("min-w-0", !worth.length && !few && "flex flex-wrap items-end justify-between gap-x-6")}>
          <div>
            <h2 id="focus-title" className={bandLabel}>
              Where To Look First
            </h2>
            <p className={cn(bandValue, "flex items-center gap-2")}>
              <span className={cn("size-3 flex-none rounded-full ring-2 ring-white/70", CATEGORY_COLORS[focus.lever].fill)} aria-hidden="true" />
              {focus.name}
            </p>
          </div>
          <p className="m-0 mt-1 text-sm text-[#e9e2f2]">{startReason(report)}</p>
        </div>
        {worth.map((w) => (
          <dl key={w.name} className={cn(statRow, bandStat)}>
            <BandStat name={w.name} value={w.of ? worthText(w.of) : "Ask On The Call"} note={w.of ? `Usual, to confirm. ${basisText(w.of)}` : "No usual number to go by."} />
          </dl>
        ))}
        {few && (
          <div className={bandStat}>
            {fixes[0] ? (
              <dl className={statRow}>
                <BandStat name="Your Service For It" value={fixes[0].name} note={amountsText(fixes[0], "No Price Set")} wide={false} />
              </dl>
            ) : (
              <>
                <h3 className={bandLabel}>Your Service For It</h3>
                <p className="m-0 mt-1 text-sm text-[#e9e2f2]">
                  None yet. Add one in{" "}
                  <Link href="/app/playbooks" className="font-bold underline">
                    Playbooks
                  </Link>
                  .
                </p>
              </>
            )}
            {example}
          </div>
        )}
      </div>
      {!few && (
        <div className="mt-4 border-t border-white/20 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
            <h3 className={bandLabel}>Your Services That Work On It</h3>
            {example}
          </div>
          <ul aria-label="Your Services That Work On It" className={cn("m-0 mt-2 grid list-none grid-cols-1 gap-2 p-0", SERVICE_COLUMNS[Math.min(fixes.length, 6)])}>
            {shown.map((f) => (
              <li key={f.id} className={cn(serviceTile, "items-baseline justify-between gap-x-3", stacked && "@3xl:flex-col")}>
                <span className="min-w-0 font-semibold break-words">{f.name}</span>
                <span className="flex-none text-[#e9e2f2] tabular-nums">{amountsText(f, "No Price Set")}</span>
              </li>
            ))}
            {shown.length < fixes.length && (
              <li className="flex">
                <SidePanel
                  title="Your Services That Work On It"
                  trigger={
                    <button type="button" className={cn(serviceTile, "grow cursor-pointer items-center justify-between font-bold hover:bg-white/20")}>
                      All {fixes.length} Services
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </button>
                  }
                >
                  <ul className="m-0 flex list-none flex-col p-0">
                    {fixes.map((f) => (
                      <li key={f.id} className="flex items-baseline justify-between gap-3 border-t border-pw-line py-2.5 text-[0.9375rem] first:border-t-0">
                        <span className="font-semibold text-pw-ink">{f.name}</span>
                        <span className="flex-none text-pw-ink2 tabular-nums">{amountsText(f, "No Price Set")}</span>
                      </li>
                    ))}
                  </ul>
                </SidePanel>
              </li>
            )}
          </ul>
        </div>
      )}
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
