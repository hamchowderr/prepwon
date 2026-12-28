import type { Metadata } from "next";
import { HomeFirstSteps, HomeOverviewView } from "@/components/app/home-overview";
import { homeOverview } from "@/lib/home";
import { firstStepsDone } from "@/lib/server/first-steps";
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
  const [{ upcoming, past }, deals] = await Promise.all([bookedCalls(db, now, 50), listDeals(db)]);
  if (upcoming.length === 0 && past.length === 0) return <HomeFirstSteps done={await firstStepsDone(db, user.id)} />;
  return <HomeOverviewView overview={homeOverview(upcoming, past, deals, now)} />;
}
