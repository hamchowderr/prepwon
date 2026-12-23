import { orgLibrary } from "@prepwon/db";
import type { Metadata } from "next";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { PlaybooksView } from "./playbooks-view";

export const metadata: Metadata = { title: "Playbooks" };
export const dynamic = "force-dynamic";

/** The company's own services, prices and industries, and everything it can add. */
export default async function PlaybooksPage() {
  const { org } = await requireOrg();
  const { control } = await services();
  const lib = orgLibrary(await control.openOrgDb(org.id));
  const [own, playbooks] = await Promise.all([lib.services(), lib.playbooks()]);
  return <PlaybooksView services={own} playbooks={playbooks} owner={org.role === "owner"} />;
}
