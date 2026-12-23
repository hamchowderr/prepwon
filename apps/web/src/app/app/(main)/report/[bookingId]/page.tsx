import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CallNotesPanel } from "@/components/app/call-notes";
import { CallReviewPanel } from "@/components/app/call-review";
import { LastCallPanel } from "@/components/app/last-call";
import { FollowUpPanel } from "@/components/app/follow-up-panel";
import { OutcomeForm } from "@/components/app/outcome-form";
import { runReportAgain } from "./actions";
import { WebsiteForm } from "./website-form";
import { Chip, pageFrame, Panel, PanelHead, secondaryAction } from "@/components/app/parts";
import { PracticeCallsPanel } from "@/components/app/practice-review";
import { ReportVersions } from "@/components/app/report-versions";
import { ReportView } from "@/components/app/report-view";
import { TypedNotesForm } from "@/components/app/typed-notes-form";
import { callNotesFor } from "@/lib/server/call-notes";
import { bookedCall, needsWebsite, noRecordingComing } from "@/lib/server/calls";
import { dealFor } from "@/lib/server/deals";
import type { RepFollowUp } from "@/lib/follow-up";
import { forward } from "@/lib/server/api";
import { headers } from "next/headers";
import { lastCallFor } from "@prepwon/db";
import { STAGE_NAMES, withoutAnswered } from "@prepwon/domain";
import { missesLeft } from "@/lib/practice";
import { missedInPractice, practiceCalls, practiceState } from "@/lib/server/practice";
import { reportVersions } from "@/lib/server/report-versions";
import { services } from "@/lib/server/services";
import { teamView } from "@/lib/server/team";
import { requireOrg } from "@/lib/server/session";
import { cn } from "@/lib/utils";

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
  const versions = await reportVersions(db, bookingId);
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
    <Panel className="flex flex-col">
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
    (call.report?.status !== "researching" || call.report.stalled) && !call.cancelledAt ? (
      <>
        {versions.length > 1 && <ReportVersions bookingId={bookingId} versions={versions} />}
        <form action={runReportAgain}>
          <input type="hidden" name="bookingId" value={bookingId} />
          <button type="submit" className={secondaryAction}>
            Run Report Again
          </button>
        </form>
        {rerun === "failed" && <p className="m-0 w-full text-sm text-pw-ink2">The report could not be started again. Try again in a moment.</p>}
      </>
    ) : null;
  // With no recording to write from, the rep's own words are what the notes and the page come from.
  const askForNotes = notes ? notes.status === "failed" : noRecordingComing(call);
  const writing = notes?.status === "writing" && !followUp?.followUp;
  const hasFollowUp = res.status !== 503 && !writing;
  // Until the follow-up page is written every card is short: they sit in one row at one height, with the notes under them.
  // A written page is long, so it gets the right column. It is written in the browser, so CSS tells the two apart, and the
  // order in the page never changes, so saving the outcome keeps what the rep is typing in the follow-up.
  const cards = 1 + (askForNotes ? 1 : 0) + (hasFollowUp ? 1 : 0);
  const row = { 1: "max-w-[28rem]", 2: "max-lg:max-w-[28rem] lg:not-has-[[data-written]]:grid-cols-[repeat(2,minmax(0,28rem))]", 3: "max-xl:not-has-[[data-written]]:max-w-[28rem] xl:not-has-[[data-written]]:grid-cols-3" }[cards];
  // The real call is set against the viewer's own practice of it, else the newest one an owner can see.
  const reviewed = practiced.filter((c) => c.review);
  const rehearsed = (reviewed.find((c) => c.userId === user.id) ?? reviewed[0])?.review ?? null;
  const afterCall = (
    <div className="flex flex-col gap-4">
      <div className={cn("group/after grid gap-4 lg:has-[[data-written]]:grid-cols-2 lg:has-[[data-written]]:grid-rows-[auto_1fr] has-[[data-written]]:items-start", row)}>
        <div className="contents min-w-0 flex-col gap-4 group-has-[[data-written]]/after:flex">
          {askForNotes && <TypedNotesForm bookingId={bookingId} typed={notes?.typed ?? null} />}
          {outcome}
        </div>
        {notes && (
          <div className="order-last col-span-full min-w-0 group-has-[[data-written]]/after:order-none group-has-[[data-written]]/after:col-span-1">
            <CallNotesPanel notes={notes} />
          </div>
        )}
        {hasFollowUp && (
          <div className="grid min-w-0 lg:group-has-[[data-written]]/after:col-start-2 lg:group-has-[[data-written]]/after:row-span-2 lg:group-has-[[data-written]]/after:row-start-1">
            <FollowUpPanel key={followUp?.followUp ? "page" : "none"} bookingId={bookingId} initial={followUp} services={orgServices} picked={call.report?.content?.fixes ?? []} />
          </div>
        )}
      </div>
      {/* Full width: it is the longest part, and beside the others it would leave their column empty. */}
      {notes?.review && <CallReviewPanel review={notes.review} practice={rehearsed} bookingId={bookingId} rerunFailed={rerun === "review"} />}
    </div>
  );
  return (
    <div className={pageFrame}>
      <ReportView call={shown} lastCall={last && <LastCallPanel last={last} />} practice={practice === "ready"} actions={actions} website={needsWebsite(call) ? <WebsiteForm bookingId={bookingId} website={call.prospect.website} /> : null} missed={missed} practiceCalls={practicePanel} afterCall={afterCall} />
    </div>
  );
}
