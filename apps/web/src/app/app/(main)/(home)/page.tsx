import type { Metadata } from "next";
import { NoticesPanel } from "@/components/app/call-notes";
import { HomeFirstSteps, HomeOverviewView } from "@/components/app/home-overview";
import { homeOverview } from "@/lib/home";
import { firstStepsDone } from "@/lib/server/first-steps";
import { noticesFor } from "@/lib/server/call-notes";
import { bookedCalls } from "@/lib/server/calls";
import { listDeals } from "@/lib/server/deals";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export const metadata: Metadata = { title: "Home" };
export const dynamic = "force-dynamic";

/** The team's week: calls coming up, reports, outcomes to log and wins; first steps until the company has a booking. */
export default async function HomePage() {
  const { org, user } = await requireOrg();
  const { control } = await services();
  const db = await control.openOrgDb(org.id);
  const now = new Date();
  const [{ upcoming, past }, deals, notices] = await Promise.all([bookedCalls(db, now, 50), listDeals(db), noticesFor(db, user.id)]);
  if (upcoming.length === 0 && past.length === 0) return <HomeFirstSteps done={await firstStepsDone(db)} />;
  return (
    <>
      {notices.length > 0 && (
        <div className="px-4 pt-4 sm:px-5">
          <NoticesPanel notices={notices.slice(0, 3)} />
        </div>
      )}
      <HomeOverviewView overview={homeOverview(upcoming, past, deals, now)} />
    </>
  );
}
