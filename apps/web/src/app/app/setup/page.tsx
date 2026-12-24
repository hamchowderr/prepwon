import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { normalizeWebsite } from "@/lib/sign-in";
import { services } from "@/lib/server/services";
import { requireUser } from "@/lib/server/session";
import { orgsForSignedIn } from "@/lib/server/team";
import { signUpWebsite } from "@/lib/server/setup";
import { SetupForm } from "./setup-form";
import { SetupFrame } from "./setup-frame";

export const metadata: Metadata = { title: "Your Company" };
export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function SetupPage({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  const { control, beta } = await services();
  if ((await orgsForSignedIn(control, user)).org) redirect("/app");
  const raw = (await searchParams).website;
  const website = normalizeWebsite((Array.isArray(raw) ? raw[0] : raw) ?? "") || (await signUpWebsite(beta, user.email));
  const guess = website ? website.split("/")[0]!.replace(/^www\./, "").split(".")[0]! : "";
  const name = guess ? guess.charAt(0).toUpperCase() + guess.slice(1) : "";

  return (
    <SetupFrame step="Company" title="Your Company" lede="Prepwon reads your website to learn what you sell. You check what it found next.">
      <SetupForm name={name} website={website} />
      <p className="m-0 text-xs text-pw-ink3">Signed in as {user.email}</p>
    </SetupFrame>
  );
}
