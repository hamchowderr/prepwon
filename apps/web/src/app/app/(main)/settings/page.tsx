import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { PageTitle, Panel, PanelHead, pageFrame, secondaryAction } from "@/components/app/parts";
import { canReadWebsite } from "@/lib/server/company";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { teamView } from "@/lib/server/team";
import { loadAuditFee } from "@/lib/server/audit-fee";
import { loadKeeps } from "@/lib/server/keeps";
import { loadOpening } from "@/lib/server/opening";
import { loadPastWork } from "@/lib/server/past-work";
import { loadLook } from "@/lib/server/look";
import { pageOf } from "@/lib/paging";
import { openTab } from "@/lib/settings-tabs";
import { cn } from "@/lib/utils";
import { loadUsage } from "@/lib/server/usage";
import { AppearanceSettings } from "./appearance-settings";
import { PageLookPanel } from "./page-look-panel";
import { SignOutButton } from "./sign-out-button";
import { TeamPanel } from "./team-panel";
import { UsagePanel } from "./usage-panel";
import { SettingsTabs } from "./settings-tabs";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user, org } = await requireOrg();
  const query = await searchParams;
  const asked = (name: string) => (typeof query[name] === "string" ? query[name] : undefined);
  const { control } = await services();
  const sent = await headers();
  const cookie = sent.get("cookie");
  const inDesktopApp = sent.get("user-agent")?.includes("Electron/");
  const [{ members, invites }, usage, look, fee, keeps, work, opening] = await Promise.all([teamView(control, org.id), loadUsage(org.id, cookie), loadLook(org.id, cookie), loadAuditFee(org.id, cookie), loadKeeps(org.id, cookie), loadPastWork(org.id, cookie), loadOpening(org.id, cookie)]);
  const rows = [
    { label: "Email", value: user.email },
    { label: "Company", value: org.name },
    { label: "Website", value: org.website ?? "Not set" },
    { label: "Your Role", value: org.role === "owner" ? "Owner" : "Member" },
  ];
  const account = (
    <Panel className="flex flex-col">
      <PanelHead title="Account" />
      <dl className="m-0 grid grid-cols-[7rem_1fr] gap-x-4 gap-y-2 px-4 pb-4 sm:px-5 text-sm">
        {rows.map((r) => (
          <div key={r.label} className="contents">
            <dt className="text-pw-ink3">{r.label}</dt>
            <dd className="m-0 min-w-0 text-pw-ink [overflow-wrap:anywhere]">{r.value}</dd>
          </div>
        ))}
      </dl>
      <div data-even className="mt-auto grid gap-3 border-t border-pw-line px-4 py-4 sm:grid-cols-2 sm:px-5">
        {org.role === "owner" && org.website && canReadWebsite() && (
          <Link href="/app/setup/services?from=settings" className={secondaryAction}>
            Read Your Website Again
          </Link>
        )}
        <SignOutButton />
      </div>
    </Panel>
  );
  const team = (
    <TeamPanel
      me={user.id}
      owner={org.role === "owner"}
      opening={opening}
      members={pageOf(members.map((m) => ({ userId: m.userId, email: m.email, name: m.name, role: m.role })), asked("members"))}
      invites={pageOf(invites.map((i) => ({ id: i.id, email: i.email, role: i.role })), asked("invites"))}
    />
  );
  const use = usage ? <UsagePanel usage={usage} /> : <p className="m-0 text-sm text-pw-ink2">This month&apos;s use can&apos;t be loaded right now. Try again in a moment.</p>;
  const page = look ? (
    <PageLookPanel company={org.name} website={org.website} owner={org.role === "owner"} saved={look.look} fee={fee} keeps={keeps} work={work} me={{ name: user.name || null, email: user.email }} />
  ) : (
    <p className="m-0 text-sm text-pw-ink2">Your prospect page&apos;s look can&apos;t be loaded right now. Try again in a moment.</p>
  );
  return (
    <div className={cn(pageFrame, "flex-1")}>
      <PageTitle title="Settings" lede="Your account, your team, the page your prospects get, this month's use and how the app looks on this device."
        // The Windows app opens its own screen for this address, so it is a plain link and there is no page behind it.
        aside={inDesktopApp && <a href="/app/settings/this-computer" className={secondaryAction}>Recording On This Computer</a>} />
      <SettingsTabs initial={openTab(query.tab)} panels={{
          account: (
            // Two blocks of one height beside the team, all ending on one line.
            <div data-ends-together className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="grid min-w-0 gap-4 lg:auto-rows-fr">
                {account}
                {use}
              </div>
              {team}
            </div>
          ),
          page,
          appearance: <AppearanceSettings />,
        }} />
    </div>
  );
}
