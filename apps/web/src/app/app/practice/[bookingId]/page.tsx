import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { secondaryAction } from "@/components/app/parts";
import { PracticeRoom } from "@/components/app/practice-room";
import { safeId } from "@/lib/server/api";
import { bookedCall } from "@/lib/server/calls";
import { practiceState } from "@/lib/server/practice";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export const metadata: Metadata = { title: "Practice Call" };
export const dynamic = "force-dynamic";

/** A rehearsal of one booked call, full screen with no sidebar. */
export default async function PracticePage({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  if (!safeId(bookingId)) notFound();
  const { org } = await requireOrg();
  const { control } = await services();
  const call = await bookedCall(await control.openOrgDb(org.id), bookingId);
  if (!call) notFound();
  const state = await practiceState(org.id, bookingId, (await headers()).get("cookie"));
  const report = call.report?.content;
  if (state !== "ready" || !report) {
    return (
      <main id="main" className="mx-auto flex min-h-svh max-w-xl flex-col items-start justify-center gap-4 p-6">
        <h1 className="m-0 font-serif text-3xl text-pw-ink">{state === "off" ? "Practice Calls Are Not Available" : "The Report Is Not Ready Yet"}</h1>
        <p className="m-0 text-pw-ink2">
          {state === "off"
            ? "The practice call service did not answer. Try again in a moment."
            : "The owner you practice with comes from the report. Practice opens once it is ready."}
        </p>
        <Link href={`/app/report/${bookingId}`} className={secondaryAction}>
          Back To The Report
        </Link>
      </main>
    );
  }
  return (
    <PracticeRoom
      bookingId={bookingId}
      owner={call.prospect.name}
      business={report.company.name}
      problems={report.problems.map((p) => p.ask)}
      numbers={report.numbersToAsk.map((n) => n.question)}
    />
  );
}
