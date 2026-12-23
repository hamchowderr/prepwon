import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CallNotesPanel } from "@/components/app/call-notes";
import { CallReviewPanel } from "@/components/app/call-review";
import { LastCallPanel } from "@/components/app/last-call";
import { FollowUpPanel } from "@/components/app/follow-up-panel";
import { OutcomeForm } from "@/components/app/outcome-form";
import { runReportAgain } from "./actions";
import { Chip, Panel, PanelHead } from "@/components/app/parts";
import { PracticeCallsPanel } from "@/components/app/practice-review";
import { ReportView } from "@/components/app/report-view";
import { TypedNotesForm } from "@/components/app/typed-notes-form";
import { callNotesFor } from "@/lib/server/call-notes";
import { bookedCall, noRecordingComing } from "@/lib/server/calls";
import { dealFor } from "@/lib/server/deals";
import type { RepFollowUp } from "@/lib/follow-up";
import { forward } from "@/lib/server/api";
import { headers } from "next/headers";
import { lastCallFor } from "@prepwon/db";
import { STAGE_NAMES, withoutAnswered } from "@prepwon/domain";
import { missesLeft } from "@/lib/practice";
import { missedInPractice, practiceCalls, practiceState } from "@/lib/server/practice";
import { services } from "@/lib/server/services";
import { teamView } from "@/lib/server/team";
import { requireOrg } from "@/lib/server/session";

export const metadata: Metadata = { title: "Report" };
export const dynamic = "force-dynamic";

/** One booked call's report, from the signed-in user's organisation only. */
export default async function BookingReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string }>;
  searchParams: Promise<{ rerun?: string; calls?: string }>;
}) {
  const { bookingId } = await params;
  const { rerun, calls } = await searchParams;
  const { user, org } = await requireOrg();
  const { control } = await services();
  const db = await control.openOrgDb(org.id);
  const call = await bookedCall(db, bookingId);
  if (!call) notFound();
  const last = await lastCallFor(db, bookingId);
  const content = call.report?.content;
  const shown = last && call.report && content ? { ...call, report: { ...call.report, content: withoutAnswered(content, last) } } : call;
  const deal = await dealFor(db, bookingId);
  const notes = await callNotesFor(db, bookingId);
  const practiced = await practiceCalls(db, bookingId, { userId: user.id, owner: org.role === "owner" });
  const missed = missesLeft(await missedInPractice(db, { bookingId, industry: call.report?.content?.industry ?? null, userId: user.id }), last);
  const orgServices = (await db.execute("SELECT id, name, price, monthly FROM services ORDER BY name")).rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    price: typeof r.price === "number" ? r.price : null,
    monthly: typeof r.monthly === "number" ? r.monthly : null,
  }));
  const cookie = (await headers()).get("cookie");
  const [res, practice] = await Promise.all([
    forward(`/orgs/${org.id}/follow-ups/${bookingId}`, { cookie }),
    practiceState(org.id, bookingId, cookie),
  ]);
  const followUp = res.ok ? ((await res.json()) as RepFollowUp) : null;
  const outcome = (
    <Panel>
      <PanelHead
        title="Call Outcome"
        aside={deal && <Chip tone={deal.stage === "won" ? "good" : deal.stage === "lost" ? "warn" : "accent"}>{STAGE_NAMES[deal.stage]}</Chip>}
      />
      <OutcomeForm bookingId={bookingId} deal={deal} />
    </Panel>
  );
  // An owner sees the whole company's practice calls, so each one says whose it is.
  const names = practiced.some((c) => c.userId !== user.id)
    ? Object.fromEntries((await teamView(control, org.id)).members.map((m) => [m.userId, m.name || m.email]))
    : {};
  const practicePanel = practiced.length > 0 ? <PracticeCallsPanel calls={practiced} names={names} query={{ calls }} /> : null;
  // A report missing sources (a source was busy, or the research failed) can be made again before the call.
  const actions =
    call.report?.status !== "researching" && !call.cancelledAt ? (
      <div className="flex flex-col items-start gap-1 sm:items-end">
        <form action={runReportAgain}>
          <input type="hidden" name="bookingId" value={bookingId} />
          <button
            type="submit"
            className="rounded-full border border-pw-line px-3 py-1 text-xs font-semibold whitespace-nowrap text-pw-ink2 hover:border-pw-ink3 hover:text-pw-ink"
          >
            Run Report Again
          </button>
        </form>
        {rerun === "failed" && <p className="m-0 text-xs text-pw-ink2">The report could not be started again. Try again in a moment.</p>}
      </div>
    ) : null;
  // With no recording to write from, the rep's own words are what the notes and the page come from.
  const askForNotes = notes ? notes.status === "failed" : noRecordingComing(call);
  const writing = notes?.status === "writing" && !followUp?.followUp;
  // The real call is set against the viewer's own practice of it, else the newest one an owner can see.
  const reviewed = practiced.filter((c) => c.review);
  const rehearsed = (reviewed.find((c) => c.userId === user.id) ?? reviewed[0])?.review ?? null;
  const afterCall = (
    <>
      {askForNotes && <TypedNotesForm bookingId={bookingId} typed={notes?.typed ?? null} />}
      {outcome}
      {notes && <CallNotesPanel notes={notes} />}
      {notes?.review && <CallReviewPanel review={notes.review} practice={rehearsed} bookingId={bookingId} rerunFailed={rerun === "review"} />}
      {res.status !== 503 && !writing && <FollowUpPanel key={followUp?.followUp ? "page" : "none"} bookingId={bookingId} initial={followUp} services={orgServices} />}
    </>
  );
  return (
    <div className="px-5 py-6 sm:px-8">
      <ReportView call={shown} lastCall={last && <LastCallPanel last={last} />} practice={practice === "ready"} actions={actions} missed={missed} practiceCalls={practicePanel} afterCall={afterCall} />
    </div>
  );
}
