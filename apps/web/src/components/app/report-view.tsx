import { amountsText, fmt, type Report, type ReportQuestion } from "@prepwon/domain";
import Link from "next/link";
import { Chip, Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { LocalTime } from "@/components/app/local-time";
import { type BookedCall, platformName } from "@/lib/server/calls";
import { LEVER_NAMES } from "@/lib/levers";
import { NEXT_STEP_QUESTION, type PracticeMisses } from "@/lib/practice";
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

const QUESTION_CHIPS: Record<ReportQuestion["from"], { label: string; tone?: "accent" }> = {
  mix: { label: "Ask First" },
  limit: { label: "Staff Or Capacity" },
  research: { label: "From The Research", tone: "accent" },
  usual: { label: "Usual In Their Industry" },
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
      <ul className="m-0 list-none px-4 pb-2 sm:px-5">
        {rows.map((r) => (
          <li key={r.name} className="flex flex-col gap-0.5 border-t border-pw-line py-2 first:border-t-0 lg:flex-row lg:items-baseline lg:gap-4">
            <span className="flex-none text-sm font-bold text-pw-ink lg:w-56">{r.name}</span>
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
 * One booked call's pre-call report, as the booking workflow stored it, in tabs so each part fits the screen.
 * `practice` offers a practice call until the meeting is over, when the page opens on `afterCall`. `actions` sits under the status chips; `practiceCalls` and `afterCall` (outcome, notes, follow-up) get their own tabs.
 */
export function ReportView({
  call,
  practice = false,
  actions,
  missed = null,
  practiceCalls,
  afterCall,
  lastCall,
}: {
  call: BookedCall;
  practice?: boolean;
  actions?: React.ReactNode;
  /** What the user missed in practice, marked until the meeting is over. */
  missed?: PracticeMisses | null;
  practiceCalls?: React.ReactNode;
  afterCall?: React.ReactNode;
  /** What the last call with this prospect settled; the report opens with it. */
  lastCall?: React.ReactNode;
}) {
  const report = call.report?.content ?? null;
  const platform = platformName(call.meetingUrl);
  const title = report?.company.name || call.prospect.name;
  const questions = report?.questions ?? [];
  const ahead = report && !call.cancelledAt && !call.over ? missed : null;
  const missedProblem = (p: { ask: string }) => p.ask === ahead?.problem;
  const missedNumber = (n: { lever: string }) => !!ahead?.numbers.some((m) => m.lever === n.lever);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <span className="flex size-14 flex-none items-center justify-center rounded-pw-12 border border-pw-line bg-pw-panel font-serif text-2xl text-pw-ink2">
            {title.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="m-0 font-serif text-[2.25rem] leading-tight font-medium break-words text-pw-ink sm:text-[2.5rem]">{title}</h1>
            <p className="m-0 text-sm break-words text-pw-ink2">
              {call.prospect.name}
              {call.prospect.email && <> · {call.prospect.email}</>}
              {call.prospect.website && <> · {hostOf(call.prospect.website)}</>}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 sm:ml-auto sm:items-end">
          <div className="flex flex-wrap gap-2">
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
          <div className="flex flex-wrap items-center gap-2">
            {call.bot?.status === "scheduled" && !call.over && (
              <Link href={`/app/live/${call.bot.callId}`} className={primaryAction}>
                Open Live Call
              </Link>
            )}
            {practice && !call.cancelledAt && !call.over && (
              <Link href={`/app/practice/${call.bookingId}`} className={secondaryAction}>
                Practice This Call
              </Link>
            )}
            {call.meetingUrl && !call.over && (
              <a href={call.meetingUrl} target="_blank" rel="noreferrer noopener" className={secondaryAction}>
                Open The Meeting Link
              </a>
            )}
          </div>
          {actions}
        </div>
      </div>

      {lastCall}

      {ahead && <MissedPanel missed={ahead} />}

      <Tabs defaultValue={afterCall && (call.over || !report) ? "after" : questions.length ? "questions" : "problems"} className="gap-4">
        <TabsList aria-label="Report" className="max-w-full flex-wrap justify-start gap-1 rounded-pw-14 bg-pw-panel p-1 group-data-[orientation=horizontal]/tabs:h-auto sm:rounded-full">
          {questions.length > 0 && (
            <TabsTrigger value="questions" className={tabTrigger}>
              Questions To Ask
            </TabsTrigger>
          )}
          <TabsTrigger value="problems" className={tabTrigger}>
            Problems To Confirm
          </TabsTrigger>
          <TabsTrigger value="numbers" className={tabTrigger}>
            Numbers To Ask
          </TabsTrigger>
          <TabsTrigger value="business" className={tabTrigger}>
            The Business
          </TabsTrigger>
          {practiceCalls && (
            <TabsTrigger value="practice" className={tabTrigger}>
              Practice Calls
            </TabsTrigger>
          )}
          {afterCall && (
            <TabsTrigger value="after" className={tabTrigger}>
              After The Call
            </TabsTrigger>
          )}
        </TabsList>

        {report && questions.length > 0 && (
          <TabsContent value="questions" className="grid max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <Panel className="self-start">
              <PanelHead title="Questions To Open With" aside="In this order" />
              <ol aria-label="Questions To Open With" className="m-0 list-none px-5 pb-2">
                {questions.map((q) => (
                  <li key={q.ask} className="flex flex-col gap-1.5 border-t border-pw-line py-4 first:border-t-0">
                    <div className="flex flex-wrap gap-2">
                      <Chip tone={QUESTION_CHIPS[q.from].tone}>{QUESTION_CHIPS[q.from].label}</Chip>
                      {missedProblem(q) && MISSED_CHIP}
                    </div>
                    <p className="m-0 font-serif text-xl leading-snug text-pw-ink">“{q.ask}”</p>
                    <p className="m-0 text-sm text-pw-ink2">{q.why}</p>
                  </li>
                ))}
              </ol>
            </Panel>
            {report.talk && (
              <div className="flex flex-col gap-5 self-start">
                <Panel>
                  <PanelHead title="Words They Use" />
                  <dl className="m-0 px-5 pb-3">
                    {report.talk.words.map((w) => (
                      <div key={w.word} className="border-t border-pw-line py-2 first:border-t-0">
                        <dt className="text-sm font-bold text-pw-ink">{w.word}</dt>
                        <dd className="m-0 text-sm text-pw-ink2">{w.means}</dd>
                      </div>
                    ))}
                  </dl>
                </Panel>
                <Panel>
                  <PanelHead title="What Puts Them Off" />
                  <ul className="m-0 list-none px-5 pb-3">
                    {report.talk.putsOff.map((t) => (
                      <li key={t} className="border-t border-pw-line py-2 text-sm text-pw-ink2 first:border-t-0">
                        {t}
                      </li>
                    ))}
                  </ul>
                </Panel>
              </div>
            )}
          </TabsContent>
        )}

        <TabsContent value="problems" className="flex max-w-4xl flex-col gap-5">
          {!report ? (
            <NoReport call={call} />
          ) : (
            <>
              {report.askFirst && questions.length === 0 && (
                <section aria-labelledby="ask-first-title" className="rounded-pw-14 border-2 border-pw-line bg-pw-surface p-6">
                  <h2 id="ask-first-title" className="m-0 text-sm font-bold text-pw-ink2">
                    Ask First
                  </h2>
                  <p className="m-0 mt-2 font-serif text-2xl leading-snug text-pw-ink">“{report.askFirst}”</p>
                  <p className="m-0 mt-2 text-sm text-pw-ink2">Their site does not show which is most of the work, and the usual numbers differ for each.</p>
                </section>
              )}
              {report.focus && (
                <section aria-labelledby="focus-title" className="rounded-pw-14 bg-[#3b426d] p-6 text-[#fbf6ee]">
                  <h2 id="focus-title" className="m-0 text-sm font-bold text-[#f2b89a]">
                    Where To Start
                  </h2>
                  <p className="m-0 mt-2 font-serif text-[2rem] leading-tight font-medium">{report.focus.name}</p>
                  <p className="m-0 mt-2 text-sm text-[#e9e2f2]">
                    {report.focus.gain === null
                      ? `From your ${report.focus.playbook} playbook${report.variant ? `, ${report.variant}` : ""}. Some usual numbers are not published, so ask for theirs to see what a lift here adds.`
                      : `With the usual numbers in your ${report.focus.playbook} playbook${report.variant ? `, ${report.variant}` : ""}, a 10% lift here adds about ${money(report.focus.gain)} a year. It is an estimate: confirm their numbers on the call.`}
                  </p>
                </section>
              )}
              <Panel>
                <PanelHead title="Likely Problems To Confirm" aside={`${report.problems.length} from the research`} />
                {report.problems.length === 0 ? (
                  <p className="m-0 px-5 pb-4 text-sm text-pw-ink2">The research did not point to a problem. Ask the numbers and listen for one.</p>
                ) : (
                  <ol className="m-0 list-none px-5 pb-2">
                    {missedFirst(report.problems, missedProblem).map((p, i) => (
                      <li key={`${p.lever}-${i}`} className="flex flex-col gap-1.5 border-t border-pw-line py-4 first:border-t-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Chip tone="accent">{LEVER_NAMES[p.lever]}</Chip>
                          <Chip>{p.basis === "business" ? "This Business" : "Their Industry"}</Chip>
                          {missedProblem(p) && MISSED_CHIP}
                        </div>
                        <p className="m-0 text-[0.9375rem] text-pw-ink">{p.problem}</p>
                        <p className="m-0 font-serif text-xl leading-snug text-pw-ink">“{p.ask}”</p>
                        <p className="m-0 text-xs break-words text-pw-ink3">
                          “{p.quote}” ·{" "}
                          <a href={p.source} target="_blank" rel="noreferrer noopener" className="underline">
                            {hostOf(p.source)}
                          </a>
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </Panel>
            </>
          )}
        </TabsContent>

        <TabsContent value="numbers" className="grid max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          {!report ? (
            <NoReport call={call} />
          ) : (
            <>
              <Panel className="self-start">
                <PanelHead title="Numbers To Ask For" aside="The profit formula runs on what they say" />
                <ul className="m-0 list-none px-5 pb-2">
                  {report.numbersToAsk.length === 0 && <li className="py-3 text-sm text-pw-ink2">They gave you every number on an earlier call.</li>}
                  {missedFirst(report.numbersToAsk, missedNumber).map((n) => (
                    <li key={n.lever} className="flex flex-col gap-0.5 border-t border-pw-line py-3 first:border-t-0 sm:flex-row sm:items-baseline sm:gap-4">
                      <span className="w-40 flex-none text-sm font-bold text-pw-ink">{n.name}</span>
                      <span className="text-[0.9375rem] text-pw-ink2">{n.question}</span>
                      {missedNumber(n) && <span className="flex-none">{MISSED_CHIP}</span>}
                      {n.usual !== undefined && (
                        <span className="text-sm whitespace-nowrap text-pw-ink3 sm:ml-auto">{n.usual === null ? "Ask" : `Usual ${fmt(n.lever, n.usual)}`}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel className="self-start">
                <PanelHead title="Fixes To Weigh" aside={<Link href="/app/playbooks" className="font-bold underline">Your Services</Link>} />
                {report.fixes.length === 0 ? (
                  <p className="m-0 px-5 pb-4 text-sm text-pw-ink2">None of your services works on these problems yet.</p>
                ) : (
                  <>
                    <p className="m-0 px-5 text-sm text-pw-ink2">Once the call confirms the problem, these of your services work on it.</p>
                    <ul className="m-0 list-none px-5 pb-2">
                      {report.fixes.map((f) => (
                        <li key={f.id} className="flex items-center justify-between gap-3 border-t border-pw-line py-2.5 first:border-t-0">
                          <span className="text-sm font-semibold text-pw-ink">{f.name}</span>
                          <span className="text-sm text-pw-ink2 tabular-nums">{amountsText(f, "No Price Set")}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Panel>
            </>
          )}
        </TabsContent>

        <TabsContent value="business" className="grid max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          {!report ? (
            <NoReport call={call} />
          ) : (
            <>
              <Panel className="self-start">
                <PanelHead title="The Business" aside={report.industry ?? undefined} />
                {report.company.description && <p className="m-0 px-5 text-sm text-pw-ink2">{report.company.description}</p>}
                <dl className="m-0 grid px-5 pb-3 sm:grid-cols-2 sm:gap-x-6">
                  {report.facts.map((f) => (
                    <div key={f.field} className="flex flex-col gap-0.5 border-t border-pw-line py-2.5">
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
              </Panel>
              <Panel className="self-start p-5">
                <h2 className="m-0 text-base font-extrabold text-pw-ink">Not Found</h2>
                {report.notFound.length === 0 && report.notes.length === 0 && (
                  <p className="m-0 mt-2 text-sm text-pw-ink2">The research found something for every part.</p>
                )}
                {report.notFound.length > 0 && (
                  <p className="m-0 mt-2 text-sm text-pw-ink2">The research found nothing for: {report.notFound.join(", ")}. Ask on the call.</p>
                )}
                {report.notes.map((n) => (
                  <p key={n} className="m-0 mt-2 text-sm text-pw-ink2">
                    {n}
                  </p>
                ))}
              </Panel>
            </>
          )}
        </TabsContent>

        {practiceCalls && (
          <TabsContent value="practice" className="max-w-4xl">
            {practiceCalls}
          </TabsContent>
        )}
        {afterCall && (
          <TabsContent value="after" className="flex max-w-4xl flex-col gap-5">
            {afterCall}
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

function NoReport({ call }: { call: BookedCall }) {
  return (
    <Panel className="self-start p-5">
      <p className="m-0 text-[0.9375rem] text-pw-ink2">
        {call.report?.status === "researching"
          ? "Prepwon is researching this business. The report fills in here when it is done."
          : "This booking has no report yet."}
      </p>
    </Panel>
  );
}
