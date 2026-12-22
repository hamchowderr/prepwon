import { Radio } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/app/local-time";
import { Chip, PageTitle, Panel, PanelHead, secondaryAction } from "@/components/app/parts";
import { bookedCalls } from "@/lib/server/calls";
import { liveCalls, liveLabel } from "@/lib/server/live-calls";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { Refresh } from "@/components/app/refresh";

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
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
      <Refresh />
      <PageTitle title="Live Calls" lede="Calls your team is on now, or that start in the next 15 minutes." />
      <Panel>
        <PanelHead title="On Now" aside={`${calls.length}`} />
        {calls.length === 0 ? (
          <div className="flex flex-col items-start gap-3 px-5 pb-5">
            <p className="m-0 text-[0.9375rem] font-semibold text-pw-ink">No Calls Live Right Now</p>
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
          </div>
        ) : (
          <ul className="m-0 list-none px-5 pb-2" aria-label="Live calls">
            {calls.map((c) => (
              <li key={c.callId} className="border-t border-pw-line first:border-t-0">
                <Link
                  href={`/app/live/${c.callId}`}
                  className="flex items-center justify-between gap-3 py-3 no-underline"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Radio className="size-4 shrink-0 text-pw-accent" aria-hidden="true" />
                    <span className="min-w-0 leading-tight">
                      <span className="block truncate text-[0.9375rem] font-semibold text-pw-ink">{c.title}</span>
                      <span className="block truncate text-xs text-pw-ink3">
                        {[c.rep, c.platform].filter(Boolean).join(" · ") || "From your booking tool"}
                      </span>
                    </span>
                  </span>
                  <Chip className="shrink-0" tone={new Date(c.startsAt) <= now ? "live" : "plain"}>{liveLabel(c.startsAt, now)}</Chip>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
