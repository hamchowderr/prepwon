import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/app/local-time";
import { PageTitle, Panel, PanelHead } from "@/components/app/parts";
import { BotChip, ReportChip } from "@/components/app/report-view";
import { type BookedCall, bookedCalls, platformName } from "@/lib/server/calls";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { CallsView } from "./calls-view";

export const metadata: Metadata = { title: "Calls" };
export const dynamic = "force-dynamic";

function CallList({ calls, empty }: { calls: BookedCall[]; empty: string }) {
  if (calls.length === 0) return <p className="m-0 px-5 pb-4 text-sm text-pw-ink2">{empty}</p>;
  return (
    <ul className="m-0 list-none px-5 pb-2">
      {calls.map((c) => {
        const platform = platformName(c.meetingUrl);
        return (
          <li key={c.bookingId} className="border-t border-pw-line first:border-t-0">
            <Link
              href={`/app/report/${c.bookingId}`}
              className="flex flex-col gap-2 py-3 no-underline sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[0.9375rem] font-semibold text-pw-ink">{c.report?.content?.company.name || c.prospect.name}</span>
                <span className="block truncate text-xs text-pw-ink3">
                  {c.startsAt ? <LocalTime iso={c.startsAt} /> : "No time set"}
                  {platform && <> · {platform}</>} · {c.prospect.name}
                </span>
              </span>
              <span className="flex flex-wrap gap-2">
                <BotChip call={c} />
                <ReportChip call={c} />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** The org's booked calls, coming up and past, each opening its report; the sample until the org has a booking. */
export default async function CallsPage() {
  const { org } = await requireOrg();
  const { control } = await services();
  const { upcoming, past } = await bookedCalls(await control.openOrgDb(org.id));
  if (upcoming.length === 0 && past.length === 0) return <CallsView />;
  return (
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
      <PageTitle title="Calls" lede="Every booked call, with its report and its meeting bot." />
      <Panel>
        <PanelHead title="Coming Up" aside={`${upcoming.length}`} />
        <CallList calls={upcoming} empty="No calls are booked." />
      </Panel>
      <Panel>
        <PanelHead title="Past Calls" aside={`${past.length}`} />
        <CallList calls={past} empty="No past calls yet." />
      </Panel>
    </div>
  );
}
