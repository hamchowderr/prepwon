import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarAccounts } from "@/components/app/calendar-accounts";
import { Panel, primaryAction } from "@/components/app/parts";
import { loadCalendars } from "@/lib/server/calendars";
import { requireOrg } from "@/lib/server/session";
import { cn } from "@/lib/utils";
import { Skip, SetupFrame } from "../setup-frame";

export const metadata: Metadata = { title: "Connect Your Calendar" };
export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Setup's last step. Once signed in, the calendar page opens with the meetings it found. */
export default async function SetupCalendarPage({ searchParams }: { searchParams: Search }) {
  const { org } = await requireOrg();
  const loaded = await loadCalendars(org.id, (await headers()).get("cookie"));
  if (!loaded) redirect("/app");
  const view = "view" in loaded ? loaded.view : null;
  const problem = "error" in loaded ? loaded.error : (await searchParams).calendar === "failed" ? "The calendar sign-in did not start. Try again in a moment." : null;

  return (
    <SetupFrame step="Calendar" title="Connect Your Calendar" lede="Prepwon finds the sales calls on it, writes a report before each one and sends a notetaker.">
      {problem && (
        <p role="alert" className="m-0 text-sm font-semibold text-pw-warn">
          {problem}
        </p>
      )}
      {view && (
        <Panel>
          <CalendarAccounts view={view} from="setup" />
        </Panel>
      )}
      {view?.calendars.some((c) => c.mine) ? (
        <Link href="/app" className={cn(primaryAction, "self-start")}>
          Open Prepwon
        </Link>
      ) : (
        <Skip to="/app" />
      )}
    </SetupFrame>
  );
}
