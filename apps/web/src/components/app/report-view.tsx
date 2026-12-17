import type { Lever, Report } from "@prepwon/domain";
import Link from "next/link";
import { Chip, Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { LocalTime } from "@/components/app/local-time";
import { type BookedCall, platformName } from "@/lib/server/calls";
import { LEVER_NAMES } from "@/lib/levers";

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

/**
 * One booked call's pre-call report, as the booking workflow stored it. `aside` goes at the top of the side column;
 * `actions` sits under the status chips.
 */
export function ReportView({ call, aside, actions }: { call: BookedCall; aside?: React.ReactNode; actions?: React.ReactNode }) {
  const report = call.report?.content ?? null;
  const platform = platformName(call.meetingUrl);
  const title = report?.company.name || call.prospect.name;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <span className="flex size-14 flex-none items-center justify-center rounded-[12px] border border-pw-line bg-pw-panel font-serif text-2xl text-pw-ink2">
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
        <div className="flex flex-col items-start gap-2 sm:items-end">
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
          {actions}
        </div>
      </div>

      {!report ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <Panel className="self-start p-5">
            <p className="m-0 text-[0.9375rem] text-pw-ink2">
              {call.report?.status === "researching"
                ? "Prepwon is researching this business. The report fills in here when it is done."
                : "This booking has no report yet."}
            </p>
          </Panel>
          {aside && <div className="flex min-w-0 flex-col gap-4">{aside}</div>}
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex min-w-0 flex-col gap-5">
            {report.focus && (
              <section aria-labelledby="focus-title" className="rounded-[14px] bg-[#3b426d] p-6 text-[#fbf6ee]">
                <h2 id="focus-title" className="m-0 text-sm font-bold text-[#f2b89a]">
                  Where To Start
                </h2>
                <p className="m-0 mt-2 font-serif text-[2rem] leading-tight font-medium">{report.focus.name}</p>
                <p className="m-0 mt-2 text-sm text-[#e9e2f2]">
                  With the usual numbers in your {report.focus.playbook} playbook, a 10% lift here adds about {money(report.focus.gain)} a year.
                  It is an estimate: confirm their numbers on the call.
                </p>
              </section>
            )}

            <Panel>
              <PanelHead title="Likely Problems To Confirm" aside={`${report.problems.length} from the research`} />
              {report.problems.length === 0 ? (
                <p className="m-0 px-5 pb-4 text-sm text-pw-ink2">The research did not point to a problem. Ask the numbers below and listen for one.</p>
              ) : (
                <ol className="m-0 list-none px-5 pb-2">
                  {report.problems.map((p, i) => (
                    <li key={`${p.lever}-${i}`} className="flex flex-col gap-1.5 border-t border-pw-line py-4 first:border-t-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Chip tone="accent">{LEVER_NAMES[p.lever]}</Chip>
                        <Chip>{p.basis === "business" ? "This Business" : "Their Industry"}</Chip>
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

            <Panel>
              <PanelHead title="Numbers To Ask For" aside="The profit formula runs on what they say" />
              <ul className="m-0 list-none px-5 pb-2">
                {report.numbersToAsk.map((n) => (
                  <li key={n.lever} className="flex flex-col gap-0.5 border-t border-pw-line py-3 first:border-t-0 sm:flex-row sm:items-baseline sm:gap-4">
                    <span className="w-40 flex-none text-sm font-bold text-pw-ink">{n.name}</span>
                    <span className="text-[0.9375rem] text-pw-ink2">{n.question}</span>
                  </li>
                ))}
              </ul>
            </Panel>

            {report.fixes.length > 0 && (
              <Panel>
                <PanelHead title="Fixes To Weigh" aside={<Link href="/app/playbooks" className="font-bold underline">Your Services</Link>} />
                <p className="m-0 px-5 text-sm text-pw-ink2">Once the call confirms the problem, these are the services of yours that work on it.</p>
                <ul className="m-0 list-none px-5 pb-2">
                  {report.fixes.map((f) => (
                    <li key={f.id} className="flex items-center justify-between gap-3 border-t border-pw-line py-2.5 first:border-t-0">
                      <span className="text-sm font-semibold text-pw-ink">{f.name}</span>
                      <span className="text-sm text-pw-ink2 tabular-nums">{f.price === null ? "No Price Set" : money(f.price)}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            {aside}
            <Panel>
              <PanelHead title="The Business" aside={report.industry ?? undefined} />
              {report.company.description && <p className="m-0 px-5 text-sm text-pw-ink2">{report.company.description}</p>}
              <dl className="m-0 flex flex-col px-5 pb-3">
                {report.facts.map((f) => (
                  <div key={f.field} className="flex flex-col gap-0.5 border-t border-pw-line py-2.5 first:border-t-0">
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
            {(report.notFound.length > 0 || report.notes.length > 0) && (
              <Panel className="p-5">
                <h2 className="m-0 text-base font-extrabold text-pw-ink">Not Found</h2>
                {report.notFound.length > 0 && (
                  <p className="m-0 mt-2 text-sm text-pw-ink2">The research found nothing for: {report.notFound.join(", ")}. Ask on the call.</p>
                )}
                {report.notes.map((n) => (
                  <p key={n} className="m-0 mt-2 text-sm text-pw-ink2">
                    {n}
                  </p>
                ))}
              </Panel>
            )}
            {call.bot?.status === "scheduled" && (
              <Link href={`/app/live/${call.bot.callId}`} className={primaryAction}>
                Open Live Call
              </Link>
            )}
            {call.meetingUrl && (
              <a href={call.meetingUrl} target="_blank" rel="noreferrer noopener" className={secondaryAction}>
                Open The Meeting Link
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
