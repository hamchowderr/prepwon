import { PRACTICE_INDUSTRIES, PRACTICE_MANNERS } from "@prepwon/domain";
import type { Metadata } from "next";
import { PageTitle } from "@/components/app/parts";
import { PracticePicker } from "@/components/app/practice-picker";
import { PracticeCallsPanel } from "@/components/app/practice-review";
import { bestByIndustry } from "@/lib/practice";
import { practiceCalls } from "@/lib/server/practice";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { teamView } from "@/lib/server/team";

export const metadata: Metadata = { title: "Practice" };
export const dynamic = "force-dynamic";

/** Practice without a booking: pick who to call and start. Past calls are listed below. */
export default async function PracticePage() {
  const { user, org } = await requireOrg();
  const { control } = await services();
  const calls = await practiceCalls(await control.openOrgDb(org.id), null, { userId: user.id, owner: org.role === "owner" });
  const names = calls.some((c) => c.userId !== user.id)
    ? Object.fromEntries((await teamView(control, org.id)).members.map((m) => [m.userId, m.name || m.email]))
    : {};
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
      {calls.length > 0 && <PracticeCallsPanel calls={calls} names={names} />}
    </div>
  );
}
