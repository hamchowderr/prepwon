import { orgLibrary } from "@prepwon/db";
import type { Metadata } from "next";
import { hasBookings } from "@/lib/server/calls";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { PlaybooksView } from "./playbooks-view";
import { SamplePlaybooks } from "./sample-playbooks";

export const metadata: Metadata = { title: "Playbooks" };
export const dynamic = "force-dynamic";

/** The company's own services, prices and industries; the sample only before its first booking, service or playbook. */
export default async function PlaybooksPage() {
  const { org } = await requireOrg();
  const { control } = await services();
  const db = await control.openOrgDb(org.id);
  const lib = orgLibrary(db);
  const [own, playbooks, booked] = await Promise.all([lib.services(), lib.playbooks(), hasBookings(db)]);
  if (!booked && own.length === 0 && playbooks.length === 0) return <SamplePlaybooks />;
  return <PlaybooksView services={own} playbooks={playbooks} owner={org.role === "owner"} />;
}
