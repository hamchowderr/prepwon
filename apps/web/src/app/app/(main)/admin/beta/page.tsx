import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app/parts";
import { isAdmin, waitlistView } from "@/lib/server/beta-admin";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { WaitlistPanels } from "./waitlist-panels";

export const metadata: Metadata = { title: "Beta Waitlist" };
export const dynamic = "force-dynamic";

/** Who is waiting for the closed beta, and who was let in or declined. Admins only; anyone else gets a 404. */
export default async function BetaWaitlistPage() {
  const { user } = await requireOrg();
  const { beta, config } = await services();
  if (!isAdmin(config.adminEmails, user.email)) notFound();
  const view = await waitlistView(beta);
  return (
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
      <PageTitle
        title="Beta Waitlist"
        lede="People who asked to join prepwon. Approve lets them sign in and emails them the link."
      />
      <WaitlistPanels view={view} />
    </div>
  );
}
