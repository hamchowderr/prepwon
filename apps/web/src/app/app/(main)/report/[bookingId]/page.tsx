import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReportView } from "@/components/app/report-view";
import { bookedCall } from "@/lib/server/calls";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export const metadata: Metadata = { title: "Report" };
export const dynamic = "force-dynamic";

/** One booked call's report, from the signed-in user's organisation only. */
export default async function BookingReportPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  const { org } = await requireOrg();
  const { control } = await services();
  const call = await bookedCall(await control.openOrgDb(org.id), bookingId);
  if (!call) notFound();
  return (
    <div className="px-5 py-6 sm:px-8">
      <ReportView call={call} />
    </div>
  );
}
