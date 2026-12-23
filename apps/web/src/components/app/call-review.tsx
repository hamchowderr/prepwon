import type { Line, PracticeReview } from "@prepwon/domain";
import { CircleCheck, CircleDashed, Minus } from "lucide-react";
import { runCallReviewAgain } from "@/app/app/(main)/report/[bookingId]/actions";
import { callReviewRows } from "@/lib/call-review";
import { numbersFound, quotedAt } from "@/lib/practice";
import type { CallNotes } from "@/lib/server/call-notes";
import { cn } from "@/lib/utils";
import { primaryAction, Panel, PanelHead } from "./parts";
import { PlayMoment, RealCallPlayer } from "./real-call-sound";
import { Refresh } from "./refresh";

const PENDING = {
  writing: "The call is being checked for the problems, the five numbers and a next step. It shows here by itself.",
  skipped: "The recording did not show which side was the rep, so the call was not reviewed.",
  failed: "The review was not written. The call's words are saved, so it can be written again.",
};

function Mark({ found, where }: { found: boolean | null; where: string }) {
  if (found === null) return <Minus className="mx-auto size-5 text-pw-ink3" aria-label={`Not covered ${where}`} />;
  return found ? (
    <CircleCheck className="mx-auto size-5 text-pw-good" aria-label={`Found ${where}`} />
  ) : (
    <CircleDashed className="mx-auto size-5 text-pw-warn" aria-label={`Missed ${where}`} />
  );
}

/** What the rep got on the real call, beside what was got in practice when the call was practiced. */
export function CallReviewPanel({
  review: { status, content },
  lines,
  practice,
  bookingId,
  rerunFailed,
}: {
  review: NonNullable<CallNotes["review"]>;
  /** Everything said, to find when a quote was. */
  lines: Line[];
  practice: PracticeReview | null;
  bookingId: string;
  rerunFailed: boolean;
}) {
  if (!content)
    return (
      <Panel aria-labelledby="call-review-title" className="w-full max-w-3xl">
        <PanelHead id="call-review-title" title="Real Call Review" />
        <div className="flex flex-col items-start gap-3 px-4 pb-5 sm:px-5">
          <p className="m-0 text-sm text-pw-ink2">{PENDING[status as keyof typeof PENDING]}</p>
          {status === "writing" && <Refresh seconds={3} />}
          {status === "failed" && (
            <form action={runCallReviewAgain}>
              <input type="hidden" name="bookingId" value={bookingId} />
              <button type="submit" className={primaryAction}>
                Write The Review Again
              </button>
            </form>
          )}
          {rerunFailed && <p className="m-0 text-sm text-pw-ink2">The review could not be started again. Try again in a moment.</p>}
        </div>
      </Panel>
    );
  const columns = practice ? "grid-cols-[minmax(0,1fr)_4rem_4rem]" : "grid-cols-[minmax(0,1fr)_4rem]";
  return (
    <Panel aria-labelledby="call-review-title" className="w-full max-w-3xl">
      <PanelHead id="call-review-title" title="Real Call Review" aside={`${numbersFound(content)} of ${content.numbers.length} numbers · Rep spoke ${content.repPercent}% of the words`} />
      <div className="px-4 pb-2 sm:px-5">
        <div className="pb-3 empty:hidden">
          <RealCallPlayer />
        </div>
        <div className={cn("grid gap-x-2 pb-2 text-center text-xs font-bold text-pw-ink2", columns)} aria-hidden="true">
          <span />
          {practice && <span>Practice</span>}
          <span>Real Call</span>
        </div>
        <ul className="m-0 list-none p-0">
          {callReviewRows(content, practice).map((r) => {
            const line = r.found && lines[quotedAt(lines, r.found) ?? -1];
            return (
              <li key={`${r.title} ${r.text}`} className={cn("grid items-start gap-x-2 gap-y-1 border-t border-pw-line py-3", columns)}>
                <h3 className="m-0 text-sm font-bold text-pw-ink">{r.title}</h3>
                {practice && <Mark found={r.practiced} where="in practice" />}
                <Mark found={!!r.found} where="on the real call" />
                <div className="col-span-full flex flex-col gap-1 text-[0.9375rem] break-words text-pw-ink2 sm:col-span-1">
                  {r.text && <p className="m-0">{r.text}</p>}
                  {r.found ? (
                    <>
                      <p className="m-0">
                        <b className="text-pw-ink">Rep:</b> “{r.found.rep}”
                      </p>
                      <p className="m-0">
                        <b className="text-pw-ink">Owner:</b> “{r.found.owner}”
                      </p>
                      {line && <PlayMoment at={line.at} />}
                    </>
                  ) : (
                    <p className="m-0">
                      Ask: <span className="font-serif text-lg text-pw-ink">“{r.question}”</span>
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </Panel>
  );
}
