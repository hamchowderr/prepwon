import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { canReadWebsite, waitingDraft } from "@/lib/server/company";
import { requireOrg } from "@/lib/server/session";
import { SetupFrame } from "../setup-frame";
import { CompanyReview } from "./company-review";

export const metadata: Metadata = { title: "What You Sell" };
export const dynamic = "force-dynamic";
// Reading a website takes several page loads and one model call.
export const maxDuration = 120;

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Setup's second step. Settings opens it alone, to read the website again. */
export default async function SetupServicesPage({ searchParams }: { searchParams: Search }) {
  const { org } = await requireOrg();
  const again = (await searchParams).from === "settings";
  if (org.role !== "owner") redirect("/app");
  if (!org.website || !canReadWebsite()) redirect(again ? "/app/settings" : "/app/setup/industries");
  const draft = await waitingDraft(org.id, (await headers()).get("cookie"));

  return (
    <SetupFrame
      step={again ? undefined : "Services"}
      title="What You Sell"
      lede={`We read ${org.website} and found this. Switch off what you don't sell. Reports only suggest the services you keep.`}
    >
      <CompanyReview waiting={draft} again={again} />
    </SetupFrame>
  );
}
