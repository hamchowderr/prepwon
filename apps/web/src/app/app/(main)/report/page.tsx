import type { Metadata } from "next";
import { ReportView } from "@/components/app/report-view";
import { nextCall } from "@/lib/server/calls";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { SampleReport } from "./sample-report";

export const metadata: Metadata = { title: "Report" };
export const dynamic = "force-dynamic";

/** The next booked call's report; the sample until the org has a booking. */
export default async function ReportPage() {
  const { org } = await requireOrg();
  const { control } = await services();
  const call = await nextCall(await control.openOrgDb(org.id));
  if (!call) return <SampleReport />;
  return (
    <div className="px-5 py-6 sm:px-8">
      <ReportView call={call} />
    </div>
  );
}
