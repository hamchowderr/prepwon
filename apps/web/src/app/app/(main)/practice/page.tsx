import { PRACTICE_INDUSTRIES, PRACTICE_MANNERS } from "@prepwon/domain";
import type { Metadata } from "next";
import { PageTitle } from "@/components/app/parts";
import { PracticePicker } from "@/components/app/practice-picker";
import { PracticeProgressPanel, TeamProgressPanel } from "@/components/app/practice-progress";
import { PracticeCallsPanel } from "@/components/app/practice-review";
import { bestByIndustry } from "@/lib/practice";
import { practiceCalls, progressByUser } from "@/lib/server/practice";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { teamView } from "@/lib/server/team";

export const metadata: Metadata = { title: "Practice" };
export const dynamic = "force-dynamic";

/** Practice without a booking: pick who to call and start. Past calls are listed below. */
export default async function PracticePage({ searchParams }: { searchParams: Promise<{ calls?: string; team?: string }> }) {
  const query = await searchParams;
  const { user, org } = await requireOrg();
  const { control } = await services();
  const viewer = { userId: user.id, owner: org.role === "owner" };
  const db = await control.openOrgDb(org.id);
  const [calls, progress, team] = await Promise.all([practiceCalls(db, null, viewer), progressByUser(db, viewer), viewer.owner ? teamView(control, org.id) : null]);
  const members = (team?.members ?? []).map((m) => ({ id: m.userId, name: m.name || m.email }));
  const others = members.filter((m) => m.id !== user.id);
  // Reps' names go on the calls only once someone besides the owner has made one.
  const names = calls.some((c) => c.userId !== user.id) ? Object.fromEntries(members.map((m) => [m.id, m.name])) : {};
  const mine = calls.filter((c) => c.userId === user.id);
  const last = mine[0]?.owner;
  return (
    <div className="flex flex-col gap-4 p-4 sm:px-5">
      <PageTitle title="Practice" lede="Prepwon plays a business owner, with a different problem on each call." />
      <PracticePicker
        industry={PRACTICE_INDUSTRIES.find((i) => i.name === last?.industry)?.id ?? "roofing"}
        mood={PRACTICE_MANNERS.find((m) => m.id === last?.manner)?.id ?? PRACTICE_MANNERS[0].id}
        best={bestByIndustry(mine)}
      />
      <PracticeProgressPanel progress={progress.get(user.id)} />
      {others.length > 0 && <TeamProgressPanel people={others.map((m) => ({ ...m, progress: progress.get(m.id) }))} query={query} />}
      {calls.length > 0 && <PracticeCallsPanel calls={calls} names={names} query={query} />}
    </div>
  );
}
