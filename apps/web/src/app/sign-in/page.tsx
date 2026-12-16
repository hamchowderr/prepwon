import type { Metadata } from "next";
import { SiteShell } from "@/components/site/shell";
import { SignInForm } from "@/components/auth/sign-in-form";
import { normalizeEmail, normalizeWebsite } from "@/lib/sign-in";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Prepwon with a code sent to your work email. No password.",
};

type Search = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export default async function SignInPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const email = normalizeEmail(first(params.email));
  const website = normalizeWebsite(first(params.website));
  return (
    <SiteShell tone="day" current="/sign-in" className="[&_main]:p-[64px_0_96px]">
      <div className="wrap flex justify-center">
        <div className="card flex w-full max-w-[480px] flex-col gap-[18px] p-[36px] max-[760px]:p-[24px]">
          <SignInForm initialEmail={email} website={website} />
        </div>
      </div>
    </SiteShell>
  );
}
