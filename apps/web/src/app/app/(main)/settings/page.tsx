import type { Metadata } from "next";
import { PageTitle, Panel, PanelHead } from "@/components/app/parts";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { teamView } from "@/lib/server/team";
import { AppearanceSettings, SignOutButton } from "./settings-view";
import { TeamPanel } from "./team-panel";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { user, org } = await requireOrg();
  const { control } = await services();
  const { members, invites } = await teamView(control, org.id);
  const rows = [
    { label: "Email", value: user.email },
    { label: "Company", value: org.name },
    { label: "Website", value: org.website ?? "Not set" },
    { label: "Your role", value: org.role === "owner" ? "Owner" : "Member" },
  ];
  return (
    <div className="flex max-w-[60rem] flex-col gap-5 px-5 py-6 sm:px-8">
      <PageTitle title="Settings" lede="How the app looks on this device, your account and your team." />
      <AppearanceSettings />
      <Panel>
        <PanelHead title="Account" />
        <dl className="m-0 grid grid-cols-[7rem_1fr] gap-x-4 gap-y-2 px-5 pb-4 text-sm">
          {rows.map((r) => (
            <div key={r.label} className="contents">
              <dt className="text-pw-ink3">{r.label}</dt>
              <dd className="m-0 min-w-0 text-pw-ink [overflow-wrap:anywhere]">{r.value}</dd>
            </div>
          ))}
        </dl>
        <div className="border-t border-pw-line px-5 py-4">
          <SignOutButton />
        </div>
      </Panel>
      <TeamPanel
        me={user.id}
        owner={org.role === "owner"}
        members={members.map((m) => ({ userId: m.userId, email: m.email, name: m.name, role: m.role }))}
        invites={invites.map((i) => ({ id: i.id, email: i.email, role: i.role }))}
      />
    </div>
  );
}
