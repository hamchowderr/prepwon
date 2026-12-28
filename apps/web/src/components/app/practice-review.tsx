import type { Line, PracticeQuote, PracticeReview } from "@prepwon/domain";
import { CircleCheck, CircleDashed } from "lucide-react";
import Link from "next/link";
import { LEVER_NAMES } from "@/lib/levers";
import { pageOf } from "@/lib/paging";
import { clock, NEXT_STEP_QUESTION, numbersFound, quotedAt } from "@/lib/practice";
import type { PracticeCall, ReviewState } from "@/lib/server/practice";
import { cn } from "@/lib/utils";
import { LocalTime } from "./local-time";
import { Pager } from "./pager";
import { Chip, Panel, PanelHead } from "./parts";
import { PushbackWords } from "./pushbacks";
import { ReadTheCall } from "./read-the-call";
import { Refresh } from "./refresh";
import type { PastPractice } from "./report-menu";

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
    <Panel className="flex max-w-2xl flex-col items-start gap-3 p-5" role="status">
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

/** From a quote, or a line's place in the call, to the conversation. */
function InTheCall({ quote, lines, className }: { quote: PracticeQuote | number; lines: Line[]; className?: string }) {
  const at = typeof quote === "number" ? quote : quotedAt(lines, quote);
  if (at === null || !lines[at]) return null;
  return (
    <ReadTheCall line={at} className={cn("cursor-pointer self-start text-sm font-semibold underline", className)}>
      Read It In The Call · {clock(Math.floor(lines[at]!.at))}
    </ReadTheCall>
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
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-4">
        <section aria-labelledby="problem-title" className="flex grow flex-col justify-center gap-3 rounded-pw-14 bg-[#3b426d] p-6 xl:gap-4 xl:p-8 text-[#fbf6ee]">
          <h2 id="problem-title" className="m-0 text-sm font-bold text-[#f2b89a]">
            The Owner&apos;s Problem · {LEVER_NAMES[r.problem.lever]}
          </h2>
          <p className="m-0 font-serif text-2xl leading-snug font-medium break-words xl:text-[2.125rem]">{r.problem.text}</p>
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

        <div className="grid gap-4 sm:grid-cols-2">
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

        {!!r.pushbacks?.length && (
          <Panel aria-labelledby="pushback-title">
            <PanelHead id="pushback-title" title="When They Pushed Back" />
            <ul className="m-0 list-none px-4 pb-1 sm:px-5">
              {r.pushbacks.map((p) => (
                <li key={p.line} className="border-t border-pw-line py-3 first:border-t-0 first:pt-0">
                  <PushbackWords pushback={p} rep="You">
                    <InTheCall quote={p.line} lines={lines} className="text-pw-ink" />
                  </PushbackWords>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>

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
    </div>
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

/** The company's practice calls, a page at a time. `names` holds other people's names, when an owner sees theirs. */
export function PracticeCallsList({ calls, names, query }: { calls: PracticeCall[]; names: Record<string, string>; query: Record<string, string | undefined> }) {
  const { rows, ...page } = pageOf(calls, query.calls);
  return (
    <>
      <ul className="m-0 list-none p-0">
        {rows.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-pw-line py-3 first:border-t-0 first:pt-0">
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
      <div className="-mx-4 sm:-mx-5">
        <Pager of={page} param="calls" query={query} label="Practice Calls" />
      </div>
    </>
  );
}

/** Practice calls a report's menu lists; the rest are on the Practice page. */
const IN_MENU = 5;

/** A booking's newest practice calls for its report's menu. `names` holds other people's names, when an owner sees theirs. */
export function pastPractice(calls: PracticeCall[], names: Record<string, string>): { practiced: PastPractice[]; more: boolean } {
  return {
    practiced: calls.slice(0, IN_MENU).map((c) => ({
      id: c.id,
      href: `/app/practice/${c.bookingId}/${c.id}`,
      startedAt: c.startedAt,
      who: names[c.userId] ?? null,
      result: c.review ? `${numbersFound(c.review)} Of ${c.review.numbers.length} Numbers` : LIST_STATE[c.state as Exclude<ReviewState, "ready">],
    })),
    more: calls.length > IN_MENU,
  };
}
