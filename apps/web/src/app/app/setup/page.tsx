import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { normalizeWebsite } from "@/lib/sign-in";
import { researchCompany } from "@/lib/server/company";
import { services } from "@/lib/server/services";
import { requireUser } from "@/lib/server/session";
import { orgsForSignedIn } from "@/lib/server/team";
import { signUpWebsite } from "@/lib/server/setup";
import { SetupForm } from "./setup-form";
import { SetupFrame } from "./setup-frame";

export const metadata: Metadata = { title: "Your Company" };
export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Setup's first step: the company as its website describes it, for the owner to confirm. Approval already had it read. */
export default async function SetupPage({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  const { control, beta } = await services();
  if ((await orgsForSignedIn(control, user)).org) redirect("/app");
  const raw = (await searchParams).website;
  const website = normalizeWebsite((Array.isArray(raw) ? raw[0] : raw) ?? "") || (await signUpWebsite(beta, user.email));
  const research = website ? await researchCompany(website, (await headers()).get("cookie")) : null;

  return (
    <SetupFrame step="Company" title="Confirm Your Company" lede="Prepwon fills this in from your company's website. Change anything that isn't right.">
      <SetupForm website={website} research={research} />
      <p className="m-0 text-xs text-pw-ink3">Signed in as {user.email}</p>
    </SetupFrame>
  );
}
