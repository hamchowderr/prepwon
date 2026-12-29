import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuditPanel } from "@/components/app/audit-panel";
import { CallNotesPanel } from "@/components/app/call-notes";
import { CallReviewPanel } from "@/components/app/call-review";
import { FollowUpPanel } from "@/components/app/follow-up-panel";
import { LaterEmailCard } from "@/components/app/later-email";
import { OutcomeForm } from "@/components/app/outcome-form";
import { WebsiteForm } from "./website-form";
import { WrongCall } from "./wrong-call";
import { Chip, pageFrame, Panel, PanelHead } from "@/components/app/parts";
import { pastPractice } from "@/components/app/practice-review";
import { RealCallSound } from "@/components/app/real-call-sound";
import { ReportMenu } from "@/components/app/report-menu";
import { ReportView } from "@/components/app/report-view";
import { CallWordsForm } from "@/components/app/call-words-form";
import { callNotesFor, stepsAfterYes } from "@/lib/server/call-notes";
import { bookedCall, formAnswers, needsWebsite, noRecordingComing, otherCallsFor } from "@/lib/server/calls";
import { dealFor, laterEmailFor } from "@/lib/server/deals";
import type { RepAudit } from "@/lib/audit";
import type { RepFollowUp } from "@/lib/follow-up";
import { forward } from "@/lib/server/api";
import { headers } from "next/headers";
import { confirmStore, endedOpen, lastCallFor, orgLibrary, pastWorkStore, resultsStore } from "@prepwon/db";
import { exampleFor, STAGE_NAMES, withoutAnswered, withoutConfirmed } from "@prepwon/domain";
import { missesLeft } from "@/lib/practice";
import { missedInPractice, practiceCalls, practiceState } from "@/lib/server/practice";
import { reportVersions } from "@/lib/server/report-versions";
import { services } from "@/lib/server/services";
import { teamView } from "@/lib/server/team";
import { requireOrg } from "@/lib/server/session";
import { STAGE_TONES } from "@/lib/stage";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Report" };
export const dynamic = "force-dynamic";

/** One booked call's report, from the signed-in user's organisation only. */
export default async function BookingReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string }>;
  searchParams: Promise<{ rerun?: string }>;
}) {
  const { bookingId } = await params;
  const { rerun } = await searchParams;
  const { user, org } = await requireOrg();
  const { control } = await services();
  const db = await control.openOrgDb(org.id);
  const call = await bookedCall(db, bookingId);
  if (!call) notFound();
  const last = await lastCallFor(db, bookingId);
  const content = call.report?.content;
  const confirmed = await confirmStore(db).read(bookingId);
  const shown = call.report && content ? { ...call, report: { ...call.report, content: withoutConfirmed(last ? withoutAnswered(content, last) : content, confirmed) } } : call;
  const versions = await reportVersions(db, bookingId);
  const deal = await dealFor(db, bookingId);
  const [notes, open, later] = await Promise.all([callNotesFor(db, bookingId), endedOpen(db, bookingId), laterEmailFor(db, bookingId)]);
  const others = await otherCallsFor(db, bookingId, { userId: user.id, owner: org.role === "owner" });
  const before = await stepsAfterYes(db, bookingId, notes);
  const results = deal?.stage === "won" ? await resultsStore(db).read(bookingId) : null;
  const practiced = await practiceCalls(db, bookingId, { userId: user.id, owner: org.role === "owner" });
  const missed = missesLeft(await missedInPractice(db, { bookingId, industry: call.report?.content?.industry ?? null, userId: user.id }), last);
  const example = exampleFor(content?.industry ?? null, await pastWorkStore(db).list());
  const orgServices = await orgLibrary(db).services();
  const cookie = (await headers()).get("cookie");
  const [res, auditRes, practice] = await Promise.all([
    forward(`/orgs/${org.id}/follow-ups/${bookingId}`, { cookie }),
    forward(`/orgs/${org.id}/audits/${bookingId}`, { cookie }),
    practiceState(org.id, bookingId, cookie),
  ]);
  const followUp = res.ok ? ((await res.json()) as RepFollowUp) : null;
  const audit = auditRes.ok ? ((await auditRes.json()) as RepAudit) : null;
  const outcome = (
    <Panel className="flex flex-col">
      <PanelHead
        title="Call Outcome"
        aside={deal && <Chip tone={STAGE_TONES[deal.stage]}>{STAGE_NAMES[deal.stage]}</Chip>}
      />
      {later && <LaterEmailCard draft={later} />}
      <OutcomeForm bookingId={bookingId} deal={deal} results={results} short={Boolean(later)} missed={notes?.missed} before={before} />
    </Panel>
  );
  // An owner sees the whole company's practice calls, so another person's says whose it is.
  const names = practiced.some((c) => c.userId !== user.id)
    ? Object.fromEntries((await teamView(control, org.id)).members.filter((m) => m.userId !== user.id).map((m) => [m.userId, m.name || m.email]))
    : {};
  // A report missing sources (a source was busy, or the research failed) can be made again before the call.
  const canRerun = (call.report?.status !== "researching" || !!call.report.stalled) && !call.cancelledAt;
  const actions = (
    <>
      <ReportMenu bookingId={bookingId} canRerun={canRerun} versions={canRerun && versions.length > 1 ? versions : []} {...pastPractice(practiced, names)} />
      {canRerun && rerun === "failed" && <p className="m-0 w-full text-sm text-pw-ink2">The report could not be started again. Try again in a moment.</p>}
    </>
  );
  // With no recording to write from, the rep's own words are what the notes and the page come from.
  const askForNotes = notes ? notes.status === "failed" : noRecordingComing(call);
  const writing = notes?.status === "writing" && !followUp?.followUp;
  const hasFollowUp = res.status !== 503 && !writing;
  // Every part is a short card, its details beside the page, so cards in a row share one size: up to three across, four two by two, five as three over two.
  const cards = [askForNotes, true, hasFollowUp, audit, notes, notes?.review].filter(Boolean).length;
  const row = ["", "max-w-[28rem]", "max-w-[28rem] @[44rem]:max-w-[57rem] @[44rem]:grid-cols-2", "max-w-[28rem] @[62rem]:max-w-none @[62rem]:grid-cols-3", "max-w-[28rem] @[44rem]:max-w-none @[44rem]:grid-cols-2", "max-w-[28rem] @[44rem]:max-w-none @[44rem]:grid-cols-2 @[62rem]:grid-cols-6 @[62rem]:*:col-span-2 @[62rem]:*:nth-[n+4]:col-span-3"][Math.min(cards, 5)];
  // The real call is set against the viewer's own practice of it, else the newest one an owner can see.
  const reviewed = practiced.filter((c) => c.review);
  const rehearsed = (reviewed.find((c) => c.userId === user.id) ?? reviewed[0])?.review ?? null;
  const afterCall = (
    <RealCallSound address={notes?.recorded ? `/api/calls/${encodeURIComponent(bookingId)}/recording` : null} mayDelete={org.role === "owner"}>
      <div className="@container">
        <div className={cn("grid gap-4", row)}>
          {askForNotes && <CallWordsForm bookingId={bookingId} typed={notes?.typed ?? null} />}
          {outcome}
          {hasFollowUp && (
            <FollowUpPanel key={followUp?.followUp ? "page" : "none"} bookingId={bookingId} initial={followUp} services={orgServices} picked={call.report?.content?.fixes ?? []} />
          )}
          {audit && <AuditPanel bookingId={bookingId} initial={audit} services={orgServices} />}
          {notes && <CallNotesPanel notes={notes} open={open ? call.prospect : null} wrongCall={others && <WrongCall from={bookingId} calls={others} />} />}
          {notes?.review && <CallReviewPanel review={notes.review} lines={notes.lines} practice={rehearsed} bookingId={bookingId} rerunFailed={rerun === "review"} />}
        </div>
      </div>
    </RealCallSound>
  );
  return (
    <div className={pageFrame}>
      <ReportView call={shown} last={last} confirmed={confirmed} practice={practice.state === "ready"} actions={actions} website={needsWebsite(call) ? <WebsiteForm bookingId={bookingId} website={call.prospect.website} /> : null} missed={missed} example={example} wrote={await formAnswers(db, bookingId)} afterCall={afterCall} />
    </div>
  );
}
