import type { Line } from "@prepwon/domain";
import Link from "next/link";
import { runReviewAgain } from "@/app/app/practice/actions";
import { clock } from "@/lib/practice";
import type { PracticeCall } from "@/lib/server/practice";
import { cn } from "@/lib/utils";
import { CallConversation } from "./call-conversation";
import type { SoundState } from "./call-player";
import { LocalTime } from "./local-time";
import { PageTitle, primaryAction, secondaryAction } from "./parts";
import { PracticeReviewView, ReviewPending } from "./practice-review";

/** One practice call's review, or where it stands. */
export function PracticeReviewScreen({
  practice,
  who,
  back,
  again,
  under,
  rerun,
}: {
  practice: PracticeCall & { lines: Line[]; sound: SoundState | null };
  /** The owner on the call. */
  who: string;
  back: { href: string; label: string };
  /** Where the rep practices the same kind of call again. */
  again: string;
  /** The part of the address between /app/practice and the call: its booking, or `industry`. */
  under: string;
  /** `failed` when writing the review again could not be started. */
  rerun?: string;
}) {
  const practiceId = practice.id;
  return (
    <main id="main" className="flex w-full flex-col gap-4 p-4 sm:px-5">
      <Link href={back.href} className="text-sm text-pw-ink2 underline">
        ← {back.label}
      </Link>
      <PageTitle
        title="Practice Review"
        lede={
          <>
            {who} · <LocalTime iso={practice.startedAt} />
            {practice.seconds !== null && <> · {clock(practice.seconds)}</>}
          </>
        }
        aside={
          <Link href={again} className={practice.state === "failed" ? secondaryAction : primaryAction}>
            Practice Again
          </Link>
        }
      />
      <div className={cn("grid items-start gap-5", practice.lines.length > 0 && "xl:grid-cols-2")}>
        <div className="flex min-w-0 flex-col gap-5">
          {practice.review ? (
            <PracticeReviewView review={practice.review} lines={practice.lines} />
          ) : (
            <ReviewPending state={practice.state}>
              {practice.state === "failed" && (
                <form action={runReviewAgain} className="flex flex-col items-start gap-2">
                  <input type="hidden" name="under" value={under} />
                  <input type="hidden" name="practiceId" value={practiceId} />
                  <button type="submit" className={primaryAction}>
                    Write The Review Again
                  </button>
                  {rerun === "failed" && <p className="m-0 text-sm text-pw-ink2">It could not be started. Try again in a moment.</p>}
                </form>
              )}
            </ReviewPending>
          )}
        </div>
        {practice.lines.length > 0 && <CallConversation lines={practice.lines} sound={practice.sound && { address: `/api/practice/audio/${encodeURIComponent(practiceId)}`, state: practice.sound }} />}
      </div>
    </main>
  );
}
