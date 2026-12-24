import { Radio } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/app/local-time";
import { Chip, PageTitle, Panel, pageFrame, primaryAction, secondaryAction } from "@/components/app/parts";
import { Refresh } from "@/components/app/refresh";
import { bookedCalls } from "@/lib/server/calls";
import { liveCalls, liveLabel } from "@/lib/server/live-calls";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Live Calls" };
export const dynamic = "force-dynamic";

/** Every call a bot is on now or joins soon, for the whole team; each opens its own room. */
export default async function LiveCallsPage() {
  const { user, org } = await requireOrg();
  const { control } = await services();
  const db = await control.openOrgDb(org.id);
  const now = new Date();
  const calls = await liveCalls(db, { userId: user.id, role: org.role }, now);
  const next = calls.length === 0 ? (await bookedCalls(db, now, 1)).upcoming[0] : undefined;
  return (
    <div className={pageFrame}>
      <Refresh />
      <PageTitle title="Live Calls" lede="Calls your team is on now, or that start in the next 15 minutes." />
      {calls.length === 0 ? (
        <Panel className="flex flex-col items-start gap-3 p-5 sm:w-fit sm:max-w-xl">
          <h2 className="m-0 text-base font-extrabold text-pw-ink">No Calls Live Right Now</h2>
          <p className="m-0 text-sm text-pw-ink2">
            {next?.startsAt ? (
              <>
                Next: {next.prospect.name} on <LocalTime iso={next.startsAt} />.{" "}
                <Link href={`/app/report/${next.bookingId}`} className="underline">
                  Read The Report
                </Link>
              </>
            ) : (
              "When a bot joins a call, it shows here and opens its own room."
            )}
          </p>
          <Link href="/app/live/sample" className={secondaryAction}>
            See How A Live Call Looks
          </Link>
        </Panel>
      ) : (
        <ul className="m-0 grid list-none auto-rows-fr grid-cols-1 gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3" aria-label="Live Calls">
          {calls.map((c) => {
            const on = new Date(c.startsAt) <= now;
            return (
              <li key={c.callId}>
                <Link href={`/app/live/${c.callId}`} className="flex h-full flex-col gap-4 rounded-pw-14 border border-pw-line bg-pw-surface p-4 text-pw-ink no-underline transition-colors hover:bg-pw-panel">
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0 leading-tight">
                      <span className="line-clamp-2 text-base font-bold break-words">{c.title}</span>
                      <span className="mt-1 block truncate text-sm text-pw-ink2">{[c.rep, c.platform].filter(Boolean).join(" · ") || "From your booking tool"}</span>
                    </span>
                    <Chip className="shrink-0" tone={on ? "live" : "plain"}>
                      {liveLabel(c.startsAt, now)}
                    </Chip>
                  </span>
                  <span className={cn(on ? primaryAction : secondaryAction, "mt-auto w-full")}>
                    <Radio className="size-4" aria-hidden="true" />
                    Open Live Call
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
