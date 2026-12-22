import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/app/local-time";
import { PageTitle, primaryAction, secondaryAction } from "@/components/app/parts";
import { PracticeReviewView, ReviewPending } from "@/components/app/practice-review";
import { clock } from "@/lib/practice";
import { bookedCall } from "@/lib/server/calls";
import { practiceCall } from "@/lib/server/practice";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { runReviewAgain } from "./actions";

export const metadata: Metadata = { title: "Practice Review" };
export const dynamic = "force-dynamic";

/** What a rep found and missed on one practice call: theirs, or anyone's for an owner. */
export default async function PracticeReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string; practiceId: string }>;
  searchParams: Promise<{ rerun?: string }>;
}) {
  const { bookingId, practiceId } = await params;
  const { rerun } = await searchParams;
  const { user, org } = await requireOrg();
  const { control } = await services();
  const db = await control.openOrgDb(org.id);
  const [call, practice] = await Promise.all([bookedCall(db, bookingId), practiceCall(db, practiceId, { userId: user.id, owner: org.role === "owner" })]);
  if (!call || practice?.bookingId !== bookingId) notFound();
  return (
    <main id="main" className="mx-auto flex max-w-4xl flex-col gap-5 px-5 py-6 sm:px-8">
      <Link href={`/app/report/${bookingId}`} className="text-sm text-pw-ink2 underline">
        ← Back To The Report
      </Link>
      <PageTitle
        title="Practice Review"
        lede={
          <>
            {call.prospect.name} · <LocalTime iso={practice.startedAt} />
            {practice.seconds !== null && <> · {clock(practice.seconds)}</>}
          </>
        }
        aside={
          <Link href={`/app/practice/${bookingId}`} className={practice.state === "failed" ? secondaryAction : primaryAction}>
            Practice Again
          </Link>
        }
      />
      {practice.review ? (
        <PracticeReviewView review={practice.review} />
      ) : (
        <ReviewPending state={practice.state}>
          {practice.state === "failed" && (
            <form action={runReviewAgain} className="flex flex-col items-start gap-2">
              <input type="hidden" name="bookingId" value={bookingId} />
              <input type="hidden" name="practiceId" value={practiceId} />
              <button type="submit" className={primaryAction}>
                Write The Review Again
              </button>
              {rerun === "failed" && <p className="m-0 text-sm text-pw-ink2">It could not be started. Try again in a moment.</p>}
            </form>
          )}
        </ReviewPending>
      )}
    </main>
  );
}
