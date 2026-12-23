import type { Metadata } from "next";
import { bookedCalls, hasBookings } from "@/lib/server/calls";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { ReportList } from "../report-list";
import { SampleReport } from "../sample-report";

export const metadata: Metadata = { title: "Report" };
export const dynamic = "force-dynamic";

/** Every booked call's report, coming up first; the sample until the org has a booking. */
export default async function ReportPage() {
  const { org } = await requireOrg();
  const { control } = await services();
  const db = await control.openOrgDb(org.id);
  const { upcoming, past } = await bookedCalls(db);
  if (upcoming.length === 0 && past.length === 0 && !(await hasBookings(db))) return <SampleReport />;
  const row = (c: (typeof upcoming)[number]) => ({
    bookingId: c.bookingId,
    name: c.report?.content?.company.name || c.prospect.name,
    email: c.prospect.email,
    startsAt: c.startsAt,
    status: c.cancelledAt ? ("cancelled" as const) : (c.report?.status ?? ("none" as const)),
    problems: c.report?.content?.problems.length ?? 0,
  });
  return <ReportList upcoming={upcoming.map(row)} past={past.map(row)} />;
}
