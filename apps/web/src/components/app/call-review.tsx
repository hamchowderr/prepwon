"use client";

import type { Line, PracticeReview } from "@prepwon/domain";
import { CircleCheck, CircleDashed, ListChecks, MessageCircleQuestionMark, Minus } from "lucide-react";
import { useState } from "react";
import { runCallReviewAgain } from "@/app/app/(main)/report/[bookingId]/actions";
import { callReviewRows } from "@/lib/call-review";
import { numbersFound, quotedAt } from "@/lib/practice";
import type { CallNotes } from "@/lib/server/call-notes";
import { cn } from "@/lib/utils";
import { CardIntro } from "./card-intro";
import { primaryAction, Panel, PanelHead, secondaryAction } from "./parts";
import { PushbackWords } from "./pushbacks";
import { PlayMoment, RealCallPlayer } from "./real-call-sound";
import { Refresh } from "./refresh";
import { SidePanel } from "./side-panel";

const PENDING = {
  writing: "The call is being checked for the problems, the five numbers and a next step. It shows here by itself.",
  skipped: "The recording did not show which side was the rep, so the call was not reviewed.",
  failed: "The review was not written. The call's words are saved, so it can be written again.",
};

function Mark({ found, where }: { found: boolean | null; where: string }) {
  if (found === null) return <Minus className="size-5 flex-none justify-self-center text-pw-ink3" aria-label={`Not covered ${where}`} />;
  return found ? (
    <CircleCheck className="size-5 flex-none justify-self-center text-pw-good" aria-label={`Found ${where}`} />
  ) : (
    <CircleDashed className="size-5 flex-none justify-self-center text-pw-warn" aria-label={`Missed ${where}`} />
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
  const [reading, setReading] = useState(false);
  if (!content)
    return (
      <Panel aria-labelledby="call-review-title" className="flex min-w-0 flex-col">
        <PanelHead id="call-review-title" title="Real Call Review" />
        <div className="flex grow flex-col gap-3 px-4 pb-5 sm:px-5">
          <CardIntro icon={ListChecks}>{PENDING[status as keyof typeof PENDING]}</CardIntro>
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
  const rows = callReviewRows(content, practice);
  const pushbacks = content.pushbacks ?? [];
  const marks = (r: (typeof rows)[number]) => (
    <>
      {practice && <Mark found={r.practiced} where="in practice" />}
      <Mark found={!!r.found} where="on the real call" />
    </>
  );
  const heads = (
    <div className={cn("grid gap-x-2 pb-1 text-center text-xs font-bold text-pw-ink2", columns)} aria-hidden="true">
      <span />
      {practice && <span>Practice</span>}
      <span>Real Call</span>
    </div>
  );
  // One player: beside the quotes while they are open, so it can be stopped from there.
  const player = (
    <div className="empty:hidden">
      <RealCallPlayer />
    </div>
  );
  return (
    <Panel aria-labelledby="call-review-title" className="flex min-w-0 flex-col">
      <PanelHead id="call-review-title" title="Real Call Review" aside={`${numbersFound(content)} of ${content.numbers.length} numbers · Rep spoke ${content.repPercent}% of the words`} />
      <div className="flex grow flex-col gap-3 px-4 pb-5 sm:px-5">
        {!reading && player}
        {/* Two even columns where the card has room, so the list is as short as the card beside it. */}
        <div className="@container flex grow flex-col">
          <ul className="m-0 grid grow list-none gap-x-6 p-0 @md:grid-cols-2">
            {rows.map((r) => (
              <li key={`${r.title} ${r.text}`} className="flex items-center gap-2 border-t border-pw-line py-1.5 text-sm text-pw-ink">
                <Mark found={!!r.found} where="on the real call" />
                {r.title}
              </li>
            ))}
            {pushbacks.length > 0 && (
              <li className="flex items-center gap-2 border-t border-pw-line py-1.5 text-sm text-pw-ink">
                <MessageCircleQuestionMark className="size-5 flex-none text-pw-ink2" aria-hidden="true" />
                {pushbacks.length === 1 ? "1 Pushback" : `${pushbacks.length} Pushbacks`}
              </li>
            )}
          </ul>
        </div>
        <SidePanel
          open={reading}
          onOpenChange={setReading}
          title="What Was Said"
          trigger={
            <button type="button" className={cn(secondaryAction, "mt-auto self-start")}>
              Read What Was Said
            </button>
          }
        >
          {player}
          <div>
            {heads}
            <ul className="m-0 list-none p-0">
              {rows.map((r) => {
                const line = r.found && lines[quotedAt(lines, r.found) ?? -1];
                return (
                  <li key={`${r.title} ${r.text}`} className={cn("grid items-start gap-x-2 gap-y-1 border-t border-pw-line py-3", columns)}>
                    <h3 className="m-0 text-sm font-bold text-pw-ink">{r.title}</h3>
                    {marks(r)}
                    <div className="col-span-full flex flex-col gap-1 text-[0.9375rem] break-words text-pw-ink2">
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
          {pushbacks.length > 0 && (
            <section aria-labelledby="pushbacks-title">
              <h3 id="pushbacks-title" className="m-0 pb-2 text-base font-extrabold text-pw-ink">
                When They Pushed Back
              </h3>
              <ul className="m-0 list-none p-0">
                {pushbacks.map((p) => (
                  <li key={p.line} className="border-t border-pw-line py-3">
                    <PushbackWords pushback={p} rep="Rep">
                      {lines[p.line] && <PlayMoment at={lines[p.line]!.at} />}
                    </PushbackWords>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </SidePanel>
      </div>
    </Panel>
  );
}
