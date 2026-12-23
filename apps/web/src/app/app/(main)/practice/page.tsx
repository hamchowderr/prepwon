import { PRACTICE_INDUSTRIES, PRACTICE_MANNERS, type PracticeManner } from "@prepwon/domain";
import type { Metadata } from "next";
import { PageTitle, Panel, PanelHead, primaryAction } from "@/components/app/parts";
import { PracticeCallsPanel } from "@/components/app/practice-review";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { practiceCalls } from "@/lib/server/practice";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { teamView } from "@/lib/server/team";

export const metadata: Metadata = { title: "Practice" };
export const dynamic = "force-dynamic";

const MOODS: Record<PracticeManner, string> = {
  vague: "Talks freely, but skips exact numbers.",
  busy: "In a hurry, with short answers.",
  burned: "Paid an agency before and it went badly.",
};

/** Practice without a booking: pick an industry and the owner's mood. Past calls are listed below. */
export default async function PracticePage() {
  const { user, org } = await requireOrg();
  const { control } = await services();
  const calls = await practiceCalls(await control.openOrgDb(org.id), null, { userId: user.id, owner: org.role === "owner" });
  const names = calls.some((c) => c.userId !== user.id)
    ? Object.fromEntries((await teamView(control, org.id)).members.map((m) => [m.userId, m.name || m.email]))
    : {};
  const mine = calls.find((c) => c.userId === user.id)?.owner;
  const industry = PRACTICE_INDUSTRIES.find((i) => i.name === mine?.industry)?.id ?? "roofing";
  const mood = PRACTICE_MANNERS.find((m) => m.id === mine?.manner)?.id ?? PRACTICE_MANNERS[0].id;
  return (
    <div className="flex max-w-4xl flex-col gap-5 px-4 py-6 sm:px-6">
      <PageTitle title="Practice" lede="Rehearse a sales call before the real one. Prepwon plays the business owner, with a different problem on each call. The review shows what you found and missed." />
      <Panel aria-labelledby="new-practice">
        <PanelHead id="new-practice" title="New Practice Call" />
        <form action="/app/practice/industry" className="flex flex-col gap-5 px-4 pb-5 sm:px-5">
          <div className="flex flex-col gap-2">
            <label htmlFor="industry" className="text-sm font-bold text-pw-ink">
              Industry
            </label>
            <Select name="industry" defaultValue={industry}>
              <SelectTrigger id="industry" className="h-10 w-full border-pw-line bg-pw-surface text-pw-ink dark:bg-pw-surface dark:hover:bg-pw-panel">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {PRACTICE_INDUSTRIES.map((i) => (
                  <SelectItem key={i.id} value={i.id}>
                    {i.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className="mb-2 p-0 text-sm font-bold text-pw-ink">Owner&apos;s Mood</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {PRACTICE_MANNERS.map((m) => (
                <label
                  key={m.id}
                  className="relative flex min-w-0 cursor-pointer flex-col rounded-pw-10 border border-pw-line p-3 has-checked:border-pw-accent has-checked:bg-pw-hl has-focus-visible:outline-2 has-focus-visible:outline-pw-accent"
                >
                  <input type="radio" name="mood" value={m.id} defaultChecked={m.id === mood} aria-describedby={`mood-${m.id}`} className="sr-only" />
                  <span className="font-bold text-pw-ink">{m.mood}</span>
                  <span id={`mood-${m.id}`} className="text-sm text-pw-ink2">
                    {MOODS[m.id]}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" className={`${primaryAction} self-start`}>
            Go To The Call
          </button>
        </form>
      </Panel>
      {calls.length > 0 && <PracticeCallsPanel calls={calls} names={names} />}
    </div>
  );
}
