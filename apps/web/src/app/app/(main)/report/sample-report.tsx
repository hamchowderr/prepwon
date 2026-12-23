import { SampleNote } from "@/components/app/parts";
import { ReportView } from "@/components/app/report-view";
import { sampleReportCall } from "@/lib/sample-report";

/** The sample report, shown until the org has a booked call. */
export function SampleReport() {
  return (
    <div className="flex flex-col gap-4 p-4 sm:px-5">
      <SampleNote>Sample report. Each booked call gets one like it, written from the prospect&apos;s website and your playbooks.</SampleNote>
      <ReportView call={sampleReportCall(Date.now())} />
    </div>
  );
}
