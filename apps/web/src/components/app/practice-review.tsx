import type { Line, PracticeQuote, PracticeReview } from "@prepwon/domain";
import { CircleCheck, CircleDashed, Mic } from "lucide-react";
import Link from "next/link";
import { LEVER_NAMES } from "@/lib/levers";
import { pageOf } from "@/lib/paging";
import { clock, NEXT_STEP_QUESTION, numbersFound, quotedAt } from "@/lib/practice";
import type { PracticeCall, ReviewState } from "@/lib/server/practice";
import { cn } from "@/lib/utils";
import { LocalTime } from "./local-time";
import { Pager } from "./pager";
import { Chip, Panel, PanelHead } from "./parts";
import { Refresh } from "./refresh";

const PENDING: Record<Exclude<ReviewState, "ready">, { title: string; text: string }> = {
  arriving: { title: "Waiting For The Call", text: "The review starts once the call's words arrive. It shows here by itself." },
  writing: { title: "Writing The Review", text: "The call is being compared with the owner you spoke to. It shows here by itself." },
  short: { title: "Too Short To Review", text: "A call needs at least a minute. Practice again and ask about their business." },
  unheard: { title: "You Were Not Heard", text: "Nothing you said came through on this call. Allow the microphone for this site, check that it is not muted, and practice again." },
  lost: { title: "No Review For This Call", text: "The call's words never arrived, so there is nothing to review." },
  failed: { title: "The Review Was Not Written", text: "The call is saved, so the review can be written again without another call." },
};

/** Where a review stands when there is none to show. Looks again by itself while one is on its way. */
export function ReviewPending({ state, children }: { state: ReviewState; children?: React.ReactNode }) {
  if (state === "ready") return null;
  return (
    <Panel className="flex flex-col items-start gap-3 p-5" role="status">
      <h2 className="m-0 text-base font-extrabold text-pw-ink">{PENDING[state].title}</h2>
      <p className="m-0 text-[0.9375rem] text-pw-ink2">{PENDING[state].text}</p>
      {children}
      {(state === "arriving" || state === "writing") && <Refresh seconds={3} />}
    </Panel>
  );
}

function Mark({ found }: { found: boolean }) {
  return found ? (
    <CircleCheck className="mt-0.5 size-5 flex-none text-pw-good" aria-label="Found" />
  ) : (
    <CircleDashed className="mt-0.5 size-5 flex-none text-pw-warn" aria-label="Missed" />
  );
}

/** From a quote to its place in the conversation. */
function InTheCall({ quote, lines, className }: { quote: PracticeQuote; lines: Line[]; className?: string }) {
  const at = quotedAt(lines, quote);
  if (at === null) return null;
  return (
    <a href={`#line-${at}`} className={cn("self-start text-sm font-semibold underline", className)}>
      Read It In The Call · {clock(Math.floor(lines[at]!.at))}
    </a>
  );
}

/** Everything said on the call. A quote's link lands on its line, which is marked. */
export function PracticeConversation({ lines }: { lines: Line[] }) {
  return (
    <Panel aria-labelledby="conversation-title">
      <PanelHead id="conversation-title" title="The Full Conversation" />
      <ol className="m-0 list-none px-2 pb-3 sm:px-3">
        {lines.map((l, i) => (
          <li key={i} id={`line-${i}`} className="flex scroll-mt-20 gap-3 rounded-pw-10 px-2 py-2 text-[0.9375rem] target:bg-pw-hl">
            <span className="w-10 flex-none text-xs leading-6 text-pw-ink3 tabular-nums">{clock(Math.floor(l.at))}</span>
            <p className="m-0 min-w-0 break-words text-pw-ink2">
              <b className="text-pw-ink">{l.rep ? "You" : "Owner"}:</b> {l.text}
            </p>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

/** The rep's line and the owner's reply, or the question that would have got one. */
function Result({ found, question, lines }: { found: PracticeQuote | null; question: string; lines: Line[] }) {
  if (!found)
    return (
      <p className="m-0 text-[0.9375rem] break-words text-pw-ink2">
        Ask: <span className="font-serif text-lg text-pw-ink">“{question}”</span>
      </p>
    );
  return (
    <div className="flex flex-col gap-1 text-[0.9375rem] break-words text-pw-ink2">
      <p className="m-0">
        <b className="text-pw-ink">You:</b> “{found.rep}”
      </p>
      <p className="m-0">
        <b className="text-pw-ink">Owner:</b> “{found.owner}”
      </p>
      <InTheCall quote={found} lines={lines} className="text-pw-ink" />
    </div>
  );
}

/** What the rep found, what they missed with the question to ask next time, and what the owner was hiding. */
export function PracticeReviewView({ review: r, lines }: { review: PracticeReview; lines: Line[] }) {
  return (
    <>
      <section aria-labelledby="problem-title" className="flex flex-col gap-3 rounded-pw-14 bg-[#3b426d] p-6 text-[#fbf6ee]">
        <h2 id="problem-title" className="m-0 text-sm font-bold text-[#f2b89a]">
          The Owner&apos;s Problem · {LEVER_NAMES[r.problem.lever]}
        </h2>
        <p className="m-0 font-serif text-2xl leading-snug font-medium break-words">{r.problem.text}</p>
        <p className="m-0 text-[0.9375rem] break-words text-[#e9e2f2]">
          {r.problem.found ? (
            <>
              You found it by asking: “{r.problem.found.rep}”
            </>
          ) : (
            <>
              You did not get to it. Ask: “{r.problem.question}”
            </>
          )}
        </p>
        {r.problem.found && <InTheCall quote={r.problem.found} lines={lines} />}
      </section>

      <Panel aria-labelledby="numbers-title">
        <PanelHead id="numbers-title" title="The Five Numbers" aside={`You asked for ${numbersFound(r)} of ${r.numbers.length}`} />
        <ul className="m-0 list-none px-4 pb-2 sm:px-5">
          {r.numbers.map((n) => (
            <li key={n.lever} className="flex gap-3 border-t border-pw-line py-3 first:border-t-0">
              <Mark found={!!n.found} />
              <div className="flex min-w-0 flex-col gap-1">
                <h3 className="m-0 text-sm font-bold text-pw-ink">{LEVER_NAMES[n.lever]}</h3>
                <Result found={n.found} question={n.question} lines={lines} />
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="grid gap-5 md:grid-cols-2">
        <Panel aria-labelledby="next-title">
          <PanelHead id="next-title" title="Next Step" />
          <div className="flex gap-3 px-4 pb-4 sm:px-5">
            <Mark found={!!r.nextStep} />
            <Result found={r.nextStep} question={NEXT_STEP_QUESTION} lines={lines} />
          </div>
        </Panel>
        <Panel aria-labelledby="talk-title">
          <PanelHead id="talk-title" title="Who Talked" />
          <p className="m-0 px-4 pb-4 text-[0.9375rem] text-pw-ink2 sm:px-5">
            You spoke {r.repPercent}% of the words, and the owner {100 - r.repPercent}%.
          </p>
        </Panel>
      </div>
    </>
  );
}

const LIST_STATE: Record<Exclude<ReviewState, "ready">, string> = {
  arriving: "Waiting For The Call",
  writing: "Writing The Review",
  short: "Too Short",
  unheard: "Not Heard",
  lost: "No Review",
  failed: "Review Failed",
};

/** A prospect's business, or the industry of a made-up owner. */
const who = (c: PracticeCall) => (c.bookingId === null ? c.owner.industry : c.owner.business);

/** The company's practice calls, on the Practice page. `names` holds other people's names, when an owner sees theirs. */
export function PracticeCallsPanel({ calls, names, query }: { calls: PracticeCall[]; names: Record<string, string>; query: Record<string, string | undefined> }) {
  const { rows, ...page } = pageOf(calls, query.calls);
  return (
    <Panel aria-labelledby="practice-title">
      <PanelHead id="practice-title" title="Practice Calls" />
      <ul className="m-0 list-none px-4 pb-2 sm:px-5">
        {rows.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-pw-line py-3 first:border-t-0">
            <Link href={`/app/practice/${c.bookingId ?? "industry"}/${c.id}`} className="min-w-0 text-sm font-semibold break-words text-pw-ink underline">
              {who(c) && <>{who(c)} · </>}
              <LocalTime iso={c.startedAt} />
              {names[c.userId] && <> · {names[c.userId]}</>}
              {c.seconds !== null && <> · {clock(c.seconds)}</>}
            </Link>
            <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {c.review ? (
                <>
                  <span className="flex items-center gap-2 text-xs font-bold text-pw-ink2">
                    <span className="flex gap-1" aria-hidden="true">
                      {c.review.numbers.map((n) => (
                        <span key={n.lever} title={LEVER_NAMES[n.lever]} className={cn("h-1.5 w-4 rounded-full", n.found ? "bg-pw-accent" : "bg-pw-line")} />
                      ))}
                    </span>
                    {numbersFound(c.review)} Of {c.review.numbers.length} Numbers
                  </span>
                  <Chip tone={c.review.problem.found ? "good" : "warn"}>{c.review.problem.found ? "Problem Found" : "Problem Missed"}</Chip>
                </>
              ) : (
                <Chip>{LIST_STATE[c.state as Exclude<ReviewState, "ready">]}</Chip>
              )}
            </span>
          </li>
        ))}
      </ul>
      <Pager of={page} param="calls" query={query} label="Practice Calls" />
    </Panel>
  );
}

/** Practice calls shown before the rest fold away. */
const FIRST_CALLS = 3;

function CallPills({ calls, names }: { calls: PracticeCall[]; names: Record<string, string> }) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
      {calls.map((c) => (
        <li key={c.id} className="min-w-0">
          <Link
            href={`/app/practice/${c.bookingId}/${c.id}`}
            className="inline-flex min-h-8 flex-wrap items-center gap-x-1.5 rounded-pw-8 border border-pw-line px-2.5 py-1 text-xs font-semibold break-words text-pw-ink no-underline transition-colors hover:bg-pw-hl"
          >
            <LocalTime iso={c.startedAt} weekday={false} />
            {names[c.userId] && <span>· {names[c.userId]}</span>}
            <span className="text-pw-ink2">· {c.review ? `${numbersFound(c.review)} Of ${c.review.numbers.length} Numbers` : LIST_STATE[c.state as Exclude<ReviewState, "ready">]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A booking's practice calls at the top of its report, as small links to their reviews. `names` holds other people's names, when an owner sees theirs. */
export function PracticeCallsStrip({ calls, names }: { calls: PracticeCall[]; names: Record<string, string> }) {
  const more = calls.slice(FIRST_CALLS);
  return (
    <section aria-label="Practice Calls" className="-mt-2 flex flex-wrap items-start gap-x-3 gap-y-2">
      <h2 className="m-0 flex min-h-8 items-center gap-1.5 text-xs font-bold text-pw-ink2">
        <Mic className="size-3.5" aria-hidden="true" />
        Practice Calls
      </h2>
      <CallPills calls={calls.slice(0, FIRST_CALLS)} names={names} />
      {more.length > 0 && (
        <details className="open:basis-full">
          <summary className="flex min-h-8 cursor-pointer items-center text-xs font-bold text-pw-ink underline">{more.length} More</summary>
          <div className="pt-2">
            <CallPills calls={more} names={names} />
          </div>
        </details>
      )}
    </section>
  );
}
