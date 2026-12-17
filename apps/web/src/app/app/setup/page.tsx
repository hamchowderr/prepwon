import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { normalizeWebsite } from "@/lib/sign-in";
import { services } from "@/lib/server/services";
import { requireUser } from "@/lib/server/session";
import { orgsForSignedIn } from "@/lib/server/team";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Set up your company" };
export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function SetupPage({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  const { control } = await services();
  if ((await orgsForSignedIn(control, user)).org) redirect("/app");
  const raw = (await searchParams).website;
  const website = normalizeWebsite((Array.isArray(raw) ? raw[0] : raw) ?? "");
  const guess = website ? website.split("/")[0]!.replace(/^www\./, "").split(".")[0]! : "";
  const name = guess ? guess.charAt(0).toUpperCase() + guess.slice(1) : "";

  return (
    <div className="flex min-h-svh items-start justify-center px-5 py-12 sm:py-20">
      <div className="flex w-full max-w-[30rem] flex-col gap-6">
        <p className="m-0 font-mono text-xs text-pw-ink3">Signed in as {user.email}</p>
        <div className="flex flex-col gap-2">
          <h1 className="m-0 font-serif text-[2.25rem] leading-[1.1] font-medium text-pw-ink">Your company</h1>
          <p className="m-0 text-[0.9375rem] text-pw-ink2">
            Prepwon reads your website to learn what you sell. Every report is written from it. You can change both later.
          </p>
        </div>
        <SetupForm name={name} website={website} />
      </div>
    </div>
  );
}
