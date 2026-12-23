import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageFrame } from "@/components/app/parts";
import { isAdmin, waitlistView } from "@/lib/server/beta-admin";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { WaitlistPanels } from "./waitlist-panels";

export const metadata: Metadata = { title: "Beta Waitlist" };
export const dynamic = "force-dynamic";

/** Who is waiting for the closed beta, and who was let in or declined. Admins only; anyone else gets a 404. */
export default async function BetaWaitlistPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const { user } = await requireOrg();
  const { beta, config } = await services();
  if (!isAdmin(config.adminEmails, user.email)) notFound();
  const view = await waitlistView(beta);
  return (
    <div className={pageFrame}>
      <WaitlistPanels view={view} query={query} />
    </div>
  );
}
