import type { Metadata } from "next";
import { bookedCalls, hasBookings } from "@/lib/server/calls";
import { services } from "@/lib/server/services";
import { listDeals } from "@/lib/server/deals";
import { requireOrg } from "@/lib/server/session";
import { talkingPoints } from "@/lib/talking-points";
import { ReportList, type ReportRow } from "../report-list";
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
  const deals = new Map((await listDeals(db)).map((d) => [d.bookingId, d]));
  const row = (c: (typeof upcoming)[number]): ReportRow => {
    const content = c.report?.content;
    return {
      bookingId: c.bookingId,
      name: content?.company.name || c.prospect.name,
      email: c.prospect.email,
      industry: content?.industry ?? null,
      startsAt: c.startsAt,
      status: c.cancelledAt ? "cancelled" : (c.report?.status ?? "none"),
      start: content?.focus?.lever ?? null,
      services: content?.fixes.map((f) => f.name) ?? [],
      ask: (content && talkingPoints(content)[0]?.ask) ?? null,
      outcome: deals.get(c.bookingId) ?? null,
    };
  };
  return <ReportList upcoming={upcoming.map(row)} past={past.map(row)} />;
}
