import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { canReadWebsite, waitingDraft } from "@/lib/server/company";
import { requireOrg } from "@/lib/server/session";
import { CompanyReview } from "./company-review";

export const metadata: Metadata = { title: "What you sell" };
export const dynamic = "force-dynamic";
// Reading a website takes several page loads and one model call.
export const maxDuration = 120;

export default async function SetupServicesPage() {
  const { org } = await requireOrg();
  if (org.role !== "owner" || !org.website || !canReadWebsite()) redirect("/app");
  const draft = await waitingDraft(org.id, (await headers()).get("cookie"));

  return (
    <div className="flex min-h-svh items-start justify-center px-5 py-12 sm:py-20">
      <div className="flex w-full max-w-[44rem] flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="m-0 font-serif text-[2.25rem] leading-[1.1] font-medium text-pw-ink">What You Sell</h1>
          <p className="m-0 text-[0.9375rem] text-pw-ink2 [overflow-wrap:anywhere]">
            From {org.website}. Change anything that is off and switch off what you don&apos;t sell. Reports only suggest the services you keep.
          </p>
        </div>
        <CompanyReview waiting={draft} />
      </div>
    </div>
  );
}
