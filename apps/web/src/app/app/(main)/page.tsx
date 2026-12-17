import type { Metadata } from "next";
import Link from "next/link";
import { NoticesPanel } from "@/components/app/call-notes";
import { secondaryAction } from "@/components/app/parts";
import { ReportView } from "@/components/app/report-view";
import { noticesFor } from "@/lib/server/call-notes";
import { nextCall } from "@/lib/server/calls";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { SampleHome } from "./sample-home";

export const metadata: Metadata = { title: "Home" };
export const dynamic = "force-dynamic";

/** The next booked call and its report; the sample until the org has a booking. */
export default async function HomePage() {
  const { org, user } = await requireOrg();
  const { control } = await services();
  const db = await control.openOrgDb(org.id);
  const call = await nextCall(db);
  if (!call) return <SampleHome />;
  const notices = await noticesFor(db, user.id);
  const upcoming = !call.startsAt || new Date(call.startsAt).getTime() >= Date.now() - 60 * 60 * 1000;
  return (
    <div className="flex flex-col gap-4 px-5 py-6 sm:px-8">
      <NoticesPanel notices={notices} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-sm font-bold text-pw-ink3">{upcoming ? "Your Next Call" : "Your Latest Call"}</p>
        <Link href="/app/calls" className={secondaryAction}>
          All Calls
        </Link>
      </div>
      <ReportView call={call} />
    </div>
  );
}
