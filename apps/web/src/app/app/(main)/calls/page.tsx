import type { Metadata } from "next";
import { BotChip, ReportChip } from "@/components/app/report-view";
import { type CallGroup, callName } from "@/lib/call-name";
import { type BookedCall, bookedCalls, myBookingIds, platformName } from "@/lib/server/calls";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { type CallRow, CallList } from "./call-list";
import { CallsView } from "./calls-view";

export const metadata: Metadata = { title: "Calls" };
export const dynamic = "force-dynamic";

/** The org's booked calls, coming up and past, each opening its report; the sample until the org has a booking. */
export default async function CallsPage() {
  const { org, user } = await requireOrg();
  const { control } = await services();
  const db = await control.openOrgDb(org.id);
  const [{ upcoming, past }, mine] = await Promise.all([bookedCalls(db), myBookingIds(db, user.id)]);
  if (upcoming.length === 0 && past.length === 0) return <CallsView />;
  const row = (c: BookedCall, group: CallGroup): CallRow => ({
    bookingId: c.bookingId,
    name: callName({ company: c.report?.content?.company.name, prospectName: c.prospect.name, email: c.prospect.email, website: c.prospect.website }),
    email: c.prospect.email,
    startsAt: c.startsAt,
    platform: platformName(c.meetingUrl),
    group,
    mine: mine.has(c.bookingId),
    chips: (
      <>
        <BotChip call={c} />
        {!c.cancelledAt && <ReportChip call={c} />}
      </>
    ),
  });
  return <CallList rows={[...upcoming.map((c) => row(c, "upcoming")), ...past.map((c) => row(c, c.cancelledAt ? "cancelled" : "past"))]} />;
}
