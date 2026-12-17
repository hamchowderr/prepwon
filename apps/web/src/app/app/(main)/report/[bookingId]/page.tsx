import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OutcomeForm } from "@/components/app/outcome-form";
import { Chip, Panel, PanelHead } from "@/components/app/parts";
import { ReportView } from "@/components/app/report-view";
import { bookedCall } from "@/lib/server/calls";
import { dealFor } from "@/lib/server/deals";
import { STAGE_NAMES } from "@prepwon/domain";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export const metadata: Metadata = { title: "Report" };
export const dynamic = "force-dynamic";

/** One booked call's report, from the signed-in user's organisation only. */
export default async function BookingReportPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  const { org } = await requireOrg();
  const { control } = await services();
  const db = await control.openOrgDb(org.id);
  const call = await bookedCall(db, bookingId);
  if (!call) notFound();
  const deal = await dealFor(db, bookingId);
  const outcome = (
    <Panel>
      <PanelHead
        title="Call Outcome"
        aside={deal && <Chip tone={deal.stage === "won" ? "good" : deal.stage === "lost" ? "warn" : "accent"}>{STAGE_NAMES[deal.stage]}</Chip>}
      />
      <OutcomeForm bookingId={bookingId} deal={deal} />
    </Panel>
  );
  return (
    <div className="px-5 py-6 sm:px-8">
      <ReportView call={call} aside={outcome} />
    </div>
  );
}
