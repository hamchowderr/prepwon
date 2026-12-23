import { matchPlaybook, PLAYBOOK_TEMPLATES, PRACTICE_INDUSTRIES, PRACTICE_MANNERS } from "@prepwon/domain";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { PageTitle } from "@/components/app/parts";
import { PracticePicker } from "@/components/app/practice-picker";
import { PracticeProgressPanel, TeamProgressPanel } from "@/components/app/practice-progress";
import { PracticeCallsPanel } from "@/components/app/practice-review";
import { bestByIndustry } from "@/lib/practice";
import { callsToPractice } from "@/lib/server/calls";
import { practiceCalls, practiceState, progressByUser } from "@/lib/server/practice";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { teamView } from "@/lib/server/team";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Practice" };
export const dynamic = "force-dynamic";

/** Pick who to call, a prospect on the calendar or an owner from any industry, and start. Past calls are listed below. */
export default async function PracticePage({ searchParams }: { searchParams: Promise<{ calls?: string; team?: string }> }) {
  const query = await searchParams;
  const { user, org } = await requireOrg();
  const { control } = await services();
  const viewer = { userId: user.id, owner: org.role === "owner" };
  const db = await control.openOrgDb(org.id);
  const [{ audio }, coming, calls, progress, team] = await Promise.all([practiceState(org.id, null, (await headers()).get("cookie")), callsToPractice(db), practiceCalls(db, null, viewer), progressByUser(db, viewer), viewer.owner ? teamView(control, org.id) : null]);
  const members = (team?.members ?? []).map((m) => ({ id: m.userId, name: m.name || m.email }));
  const others = members.filter((m) => m.id !== user.id);
  const names = Object.fromEntries(others.map((m) => [m.id, m.name]));
  const mine = calls.filter((c) => c.userId === user.id);
  const made = mine.filter((c) => c.bookingId === null);
  const last = made[0]?.owner;
  const prospects = coming.map((c) => ({
    bookingId: c.bookingId,
    business: c.report!.content!.company.name || c.prospect.name,
    person: c.prospect.name,
    startsAt: c.startsAt!,
    industry: PRACTICE_INDUSTRIES.find((i) => i.id === matchPlaybook(c.report!.content!.industry, PLAYBOOK_TEMPLATES)?.id)?.id ?? null,
  }));
  return (
    <div className="flex flex-col gap-4 p-4 sm:px-5">
      <PageTitle title="Practice" lede="Prepwon plays one of your prospects, or an owner from any industry." />
      <PracticePicker
        audio={audio}
        prospects={prospects}
        industry={PRACTICE_INDUSTRIES.find((i) => i.name === last?.industry)?.id ?? "roofing"}
        mood={PRACTICE_MANNERS.find((m) => m.id === last?.manner)?.id ?? PRACTICE_MANNERS[0].id}
        best={bestByIndustry(made)}
      />
      <div className={cn("grid items-start gap-4", calls.length > 0 && (progress.has(user.id) ? "lg:grid-cols-2" : "lg:max-w-3xl"))}>
        <PracticeProgressPanel progress={progress.get(user.id)} />
        {calls.length > 0 && <PracticeCallsPanel calls={calls} names={names} query={query} />}
      </div>
      {others.length > 0 && <TeamProgressPanel people={others.map((m) => ({ ...m, progress: progress.get(m.id) }))} query={query} />}
    </div>
  );
}
