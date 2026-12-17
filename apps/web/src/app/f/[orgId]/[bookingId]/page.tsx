import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AcceptForm } from "@/components/accept-form";
import { FollowUpView } from "@/components/follow-up-view";
import type { PublicFollowUp } from "@/lib/follow-up";
import { forward, safeId } from "@/lib/server/api";

export const metadata: Metadata = { title: "Your Plan", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** The page a prospect gets after the call. The link's token is the only key; each visit counts as an open. */
export default async function FollowUpPublicPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgId: string; bookingId: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { orgId, bookingId } = await params;
  const { token } = await searchParams;
  if (!safeId(orgId) || !safeId(bookingId) || !token) notFound();
  const res = await forward(`/follow-up/${orgId}/${bookingId}?token=${encodeURIComponent(token)}`, {});
  if (!res.ok) notFound();
  const { page, acceptedName, payUrl } = (await res.json()) as PublicFollowUp;
  return (
    <div className="pw-app flex min-h-svh flex-col">
      <header className="border-b border-pw-line px-5 py-4">
        <span className="font-serif text-xl break-words text-pw-ink">{page.from}</span>
      </header>
      <main id="main" className="mx-auto w-full max-w-2xl min-w-0 flex-1 p-5 sm:py-10">
        <FollowUpView page={page}>
          <AcceptForm action={`/api/f/${orgId}/${bookingId}/accept?token=${encodeURIComponent(token)}`} acceptedName={acceptedName} payUrl={payUrl ?? null} />
        </FollowUpView>
      </main>
    </div>
  );
}
