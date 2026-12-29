import { hasDesktopApp } from "@prepwon/auth";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { BotChip, ReportChip } from "@/components/app/report-view";
import { NO_FACTS } from "@/lib/call-card";
import { type CallGroup, callName, personName } from "@/lib/call-name";
import { callFacts } from "@/lib/server/call-card";
import { allCalls, bookingOwners, hasBookings, type ListedCall, platformName, rowBot } from "@/lib/server/calls";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { teamView } from "@/lib/server/team";
import type { CallRow } from "./call-card";
import { CallList } from "./call-list";
import { CallsView } from "./calls-view";

export const metadata: Metadata = { title: "Calls" };
export const dynamic = "force-dynamic";

/** The org's booked calls, coming up and past, each opening its report; the sample until the org has a booking. */
export default async function CallsPage() {
  const { org, user } = await requireOrg();
  const { auth, control } = await services();
  const db = await control.openOrgDb(org.id);
  const [{ upcoming, past }, owners, { members }, facts, desktop] = await Promise.all([
    allCalls(db),
    bookingOwners(db),
    teamView(control, org.id),
    callFacts(db, { userId: user.id, owner: org.role === "owner" }),
    hasDesktopApp(auth, await headers()),
  ]);
  if (upcoming.length === 0 && past.length === 0 && !(await hasBookings(db))) return <CallsView />;
  // Alone, every call is yours, so no row needs to say whose it is.
  const team = new Map(members.length > 1 ? members.map((m) => [m.userId, m.name || m.email]) : []);
  const row = (c: ListedCall, group: CallGroup): CallRow => {
    const name = callName({ company: c.company, prospectName: c.prospect.name, email: c.prospect.email, website: c.prospect.website });
    const person = personName(c.prospect.name, c.prospect.email);
    return {
      bookingId: c.bookingId,
      name,
      person: person === name ? null : person,
      facts: facts.get(c.bookingId) ?? NO_FACTS,
      email: c.prospect.email,
      startsAt: c.startsAt,
      platform: platformName(c.meetingUrl),
      group,
      owners: (owners.get(c.bookingId) ?? []).flatMap((id) => {
        const name = team.get(id);
        return name ? [{ name, you: id === user.id }] : [];
      }),
      bot: c.cancelledAt ? null : rowBot(c),
      chips: c.cancelledAt ? <BotChip call={c} /> : <ReportChip call={c} />,
    };
  };
  return <CallList desktop={desktop} rows={[...upcoming.map((c) => row(c, "upcoming")), ...past.map((c) => row(c, c.cancelledAt ? "cancelled" : "past"))]} />;
}
