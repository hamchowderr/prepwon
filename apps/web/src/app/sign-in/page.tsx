import type { Metadata } from "next";
import { SiteShell } from "@/components/site/shell";
import { SignInForm } from "@/components/auth/sign-in-form";
import { readConfig } from "@/lib/server/config";
import { normalizeEmail, normalizeWebsite } from "@/lib/sign-in";
import { newHere } from "@/lib/sign-in-flow";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to prepwon with a code sent to your work email. No password.",
};

type Search = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export default async function SignInPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const email = normalizeEmail(first(params.email));
  const website = normalizeWebsite(first(params.website));
  // prepwon.com's Join the Beta forms add join=1: a refused new email goes straight onto the waitlist.
  const autoJoin = first(params.join) === "1";
  // A friend's share link carries their code: it moves them up when this email joins.
  const ref = first(params.ref).trim().slice(0, 32);
  // The beta form's answers; the server keeps only listed choices.
  const answers = { builds: first(params.builds), calls: first(params.calls), crm: first(params.crm) };
  return (
    <SiteShell tone="night" className="[&_main]:p-[64px_0_96px]">
      <div className="w flex justify-center">
        <div className="pn flex w-full max-w-[480px] flex-col gap-[18px] p-[36px] max-[760px]:p-[24px]">
          <SignInForm initialEmail={email} website={website} autoJoin={autoJoin} referral={ref} answers={answers} newHere={newHere(readConfig().signUps)} />
        </div>
      </div>
    </SiteShell>
  );
}
