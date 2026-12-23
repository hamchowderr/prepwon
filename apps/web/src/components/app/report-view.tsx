import { fmt, type Report } from "@prepwon/domain";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Chip, Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { LocalTime } from "@/components/app/local-time";
import { type BookedCall, platformName } from "@/lib/server/calls";
import { LEVER_NAMES } from "@/lib/levers";
import { type TalkingPoint, talkingPoints } from "@/lib/talking-points";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Math.round(n));

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** The report's state in a chip. */
export function ReportChip({ call }: { call: BookedCall }) {
  const status = call.report?.status;
  if (status === "ready") return <Chip tone="good">Report Ready</Chip>;
  if (status === "incomplete") return <Chip tone="warn">Report Incomplete</Chip>;
  if (status === "researching") return <Chip tone="accent">Researching</Chip>;
  return <Chip>No Report Yet</Chip>;
}

/** The meeting bot's state in a chip. */
export function BotChip({ call }: { call: BookedCall }) {
  const bot = call.bot;
  if (call.cancelledAt) return <Chip tone="warn">Meeting Cancelled</Chip>;
  if (!bot || bot.status === "pending") return <Chip>Bot Not Scheduled</Chip>;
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

const tabTrigger =
  "rounded-full px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap text-pw-ink2 data-[state=active]:bg-pw-hl data-[state=active]:text-pw-ink data-[state=active]:shadow-none";

/**
 * One booked call's pre-call report, as the booking workflow stored it, on one page. After The Call (outcome, notes,
 * follow-up) is the only other view, because it is used at another time.
 * `practice` offers a practice call until the meeting is over. `actions` sits with the call's buttons.
 */
export function ReportView({
  call,
  practice = false,
  actions,
  practiceCalls,
  afterCall,
}: {
  call: BookedCall;
  practice?: boolean;
  actions?: React.ReactNode;
  practiceCalls?: React.ReactNode;
  afterCall?: React.ReactNode;
}) {
  const report = call.report?.content ?? null;
  const platform = platformName(call.meetingUrl);
  const title = report?.company.name || call.prospect.name;
  const body = report ? <ReportBody report={report} practiceCalls={practiceCalls} /> : <NoReport call={call} practiceCalls={practiceCalls} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="m-0 font-serif text-[2rem] leading-tight font-medium break-words text-pw-ink">{title}</h1>
          <p className="m-0 text-sm break-words text-pw-ink2">
            {call.prospect.name}
            {call.prospect.email && <> · {call.prospect.email}</>}
            {call.prospect.website && <> · {hostOf(call.prospect.website)}</>}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {call.startsAt && (
              <Chip tone="accent">
                <span>
                  <LocalTime iso={call.startsAt} />
                  {platform && <> · {platform}</>}
                </span>
              </Chip>
            )}
            <BotChip call={call} />
            <ReportChip call={call} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {call.bot?.status === "scheduled" && (
            <Link href={`/app/live/${call.bot.callId}`} className={primaryAction}>
              Open Live Call
            </Link>
          )}
          {practice && !call.cancelledAt && !isOver(call) && (
            <Link href={`/app/practice/${call.bookingId}`} className={secondaryAction}>
              Practice This Call
            </Link>
          )}
          {call.meetingUrl && (
            <a href={call.meetingUrl} target="_blank" rel="noreferrer noopener" className={secondaryAction}>
              Open The Meeting Link
            </a>
          )}
          {actions}
        </div>
      </div>

      {afterCall ? (
        <Tabs defaultValue={isOver(call) || !report ? "after" : "report"} className="gap-4">
          <TabsList aria-label="Report" className="gap-1 rounded-full bg-pw-panel p-1 group-data-[orientation=horizontal]/tabs:h-auto">
            <TabsTrigger value="report" className={tabTrigger}>
              Report
            </TabsTrigger>
            <TabsTrigger value="after" className={tabTrigger}>
              After The Call
            </TabsTrigger>
          </TabsList>
          <TabsContent value="report">{body}</TabsContent>
          <TabsContent value="after">{afterCall}</TabsContent>
        </Tabs>
      ) : (
        body
      )}
    </div>
  );
}

/** The report's parts, most used first: where to start, what to ask how they talk, then what the research read. */
function ReportBody({ report, practiceCalls }: { report: Report; practiceCalls?: React.ReactNode }) {
  const points = talkingPoints(report);
  // The description opens the panel, so it is not listed again as a fact.
  const facts = report.facts.filter((f) => f.field !== "company_description");
  const [firstPoints, morePoints] = fold(points, 5);
  const [firstFacts, moreFacts] = fold(facts, 9);
  return (
    <div className="flex flex-col gap-4">
      {report.focus && <WhereToStart report={report} focus={report.focus} />}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel aria-labelledby="ask-title" className="min-w-0">
          <PanelHead id="ask-title" title="Questions To Ask" aside={points.length > 0 ? "In this order" : undefined} />
          {points.length === 0 ? (
            <p className="m-0 px-5 pb-4 text-sm text-pw-ink2">The research did not point to a problem. Ask the numbers and listen for one.</p>
          ) : (
            <ol aria-label="Questions To Ask" className="m-0 list-none px-4 pb-1 sm:px-5">
              {firstPoints.map((t) => (
                <Point key={t.ask} point={t} />
              ))}
            </ol>
          )}
          {morePoints.length > 0 && (
            <More label={`${morePoints.length} More Questions`}>
              <ol aria-label="More Questions" className="m-0 list-none p-0">
                {morePoints.map((t) => (
                  <Point key={t.ask} point={t} />
                ))}
              </ol>
            </More>
          )}
        </Panel>

        <Panel aria-labelledby="numbers-title" className="min-w-0">
          <PanelHead id="numbers-title" title="Numbers To Ask For" />
          <ul className="m-0 list-none px-4 pb-1 sm:px-5">
            {report.numbersToAsk.map((n) => (
              <li key={n.lever} className="border-t border-pw-line py-2.5 first:border-t-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-bold text-pw-ink">{n.name}</span>
                  {n.usual !== undefined && (
                    <span className="text-sm whitespace-nowrap text-pw-ink3">{n.usual === null ? "Ask" : `Usual ${fmt(n.lever, n.usual)}`}</span>
                  )}
                </div>
                <p className="m-0 text-sm text-pw-ink2">{n.question}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {report.talk && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
          <Panel aria-labelledby="words-title">
            <PanelHead id="words-title" title="Words They Use" />
            <dl className="m-0 grid gap-x-6 gap-y-1 px-4 pb-4 text-sm sm:grid-cols-2 sm:px-5">
              {report.talk.words.map((w) => (
                <div key={w.word}>
                  <dt className="inline font-bold text-pw-ink">{w.word}:</dt> <dd className="m-0 inline text-pw-ink2">{w.means}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel aria-labelledby="off-title">
            <PanelHead id="off-title" title="What Puts Them Off" />
            <ul className="m-0 flex list-disc flex-col gap-1 pr-4 pb-4 pl-9 text-sm text-pw-ink2 sm:pr-5">
              {report.talk.putsOff.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </Panel>
        </div>
      )}

      {practiceCalls}

      <Panel aria-labelledby="business-title">
        <PanelHead id="business-title" title="The Business" aside={report.industry ?? undefined} />
        <div className="flex flex-col gap-3 px-4 pb-4 sm:px-5">
          {report.company.description && <p className="m-0 text-sm text-pw-ink2">{report.company.description}</p>}
          {firstFacts.length > 0 && <Facts facts={firstFacts} />}
          {moreFacts.length > 0 && (
            <More label={`${moreFacts.length} More Facts`} className="px-0 pb-0 sm:px-0">
              <Facts facts={moreFacts} />
            </More>
          )}
          {report.notFound.length > 0 && (
            <p className="m-0 text-sm text-pw-ink2">
              <b className="text-pw-ink">Not Found:</b> {report.notFound.join(", ")}. Ask on the call.
            </p>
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

function Point({ point: t }: { point: TalkingPoint }) {
  return (
    <li className="border-t border-pw-line py-3 first:border-t-0">
      <p className="m-0 font-serif text-lg leading-snug text-pw-ink">“{t.ask}”</p>
      <p className="m-0 mt-1 text-sm text-pw-ink2">
        <Chip tone={POINT_CHIPS[t.from].tone} className="mr-2">
          {POINT_CHIPS[t.from].label}
        </Chip>
        {t.why}
      </p>
      {t.proof && (
        <p className="m-0 mt-1 text-xs break-words text-pw-ink3">
          {LEVER_NAMES[t.proof.lever]} · “{t.proof.quote}”
          {t.proof.source && (
            <>
              {" "}
              ·{" "}
              <a href={t.proof.source} target="_blank" rel="noreferrer noopener" className="underline">
                {hostOf(t.proof.source)}
              </a>
            </>
          )}
        </p>
      )}
    </li>
  );
}

function Facts({ facts }: { facts: Report["facts"] }) {
  return (
    <dl className="m-0 gap-x-6 sm:columns-2 xl:columns-3">
      {facts.map((f) => (
        <div key={f.field} className="break-inside-avoid pb-3">
          <dt className="text-xs font-bold text-pw-ink3">{f.label}</dt>
          <dd className="m-0 text-sm break-words text-pw-ink">
            {value(f.value)}
            {f.source && (
              <>
                {" "}
                <a href={f.source} target="_blank" rel="noreferrer noopener" className="text-xs text-pw-ink3 underline">
                  {hostOf(f.source)}
                </a>
              </>
            )}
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
        <p className="m-0 font-serif text-2xl leading-tight font-medium">{focus.name}</p>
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
                <span className="text-[#e9e2f2] tabular-nums">{f.price === null ? "No Price Set" : money(f.price)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** A call that started more than an hour ago opens on After The Call. */
function isOver(call: BookedCall): boolean {
  return !!call.startsAt && Date.parse(call.startsAt) < Date.now() - 60 * 60 * 1000;
}

function NoReport({ call, practiceCalls }: { call: BookedCall; practiceCalls?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <Panel className="p-5">
        <p className="m-0 text-[0.9375rem] text-pw-ink2">
          {call.report?.status === "researching"
            ? "Prepwon is researching this business. The report fills in here when it is done."
            : "This booking has no report yet."}
        </p>
      </Panel>
      {practiceCalls}
    </div>
  );
}
