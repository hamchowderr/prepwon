import { numberQuestions } from "@prepwon/domain";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { PracticeClosed } from "@/components/app/practice-closed";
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
  const { state, audio } = await practiceState(org.id, bookingId, (await headers()).get("cookie"));
  const report = call.report?.content;
  const back = { href: `/app/report/${bookingId}`, label: "Back To The Report" };
  if (state !== "ready" || !report) return <PracticeClosed waiting={state !== "off"} back={back} />;
  return (
    <PracticeRoom
      audio={audio}
      start={{ url: `/api/practice/${bookingId}` }}
      back={back}
      reviews={`/app/practice/${bookingId}`}
      owner={call.prospect.name}
      business={report.company.name}
      questions={{
        title: "Questions From The Report",
        problemsTitle: "Problems To Confirm",
        problems: report.problems.map((p) => p.ask),
        numbers: numberQuestions(report),
      }}
    />
  );
}
