import type { Metadata } from "next";
import { headers } from "next/headers";
import { Hanken_Grotesk } from "next/font/google";
import { notFound } from "next/navigation";
import { userAgent } from "next/server";
import { cache } from "react";
import { AcceptForm } from "@/components/accept-form";
import { FollowUpView } from "@/components/follow-up-view";
import { PlanPage } from "@/components/plan/plan-page";
import type { PublicFollowUp } from "@/lib/follow-up";
import { lookStyle } from "@/lib/page-look";
import { forward, safeId } from "@/lib/server/api";

const font = Hanken_Grotesk({ subsets: ["latin"], display: "swap", variable: "--font-plan" });

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ orgId: string; bookingId: string }>;
  searchParams: Promise<{ token?: string }>;
};

/**
 * The page for a valid link, else null. Cached per visit: the server counts each request as an open,
 * except a chat app's link preview and, by the cookie, someone signed in at the agency.
 */
const loadFollowUp = cache(async (orgId: string, bookingId: string, token: string | undefined): Promise<PublicFollowUp | null> => {
  if (!safeId(orgId) || !safeId(bookingId) || !token) return null;
  const visitor = await headers();
  const preview = userAgent({ headers: visitor }).isBot ? "&preview=1" : "";
  const res = await forward(`/follow-up/${orgId}/${bookingId}?token=${encodeURIComponent(token)}${preview}`, { cookie: visitor.get("cookie") });
  return res.ok ? ((await res.json()) as PublicFollowUp) : null;
});

/** The link's preview names the agency that sent it, not prepwon. */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { orgId, bookingId } = await params;
  const { token } = await searchParams;
  const from = (await loadFollowUp(orgId, bookingId, token))?.page.from;
  const title = from ? `Your Plan From ${from}` : "Your Plan";
  const description = "What we talked about on our call, the plan and the next step.";
  return {
    title: { absolute: title },
    description,
    openGraph: { type: "website", title, description, ...(from && { siteName: from }) },
    twitter: { card: "summary", title, description },
    robots: { index: false, follow: false },
  };
}

/** The page a prospect gets after the call. The link's token is the only key; each visit by the prospect counts as an open. */
export default async function FollowUpPublicPage({ params, searchParams }: Props) {
  const { orgId, bookingId } = await params;
  const { token } = await searchParams;
  const followUp = await loadFollowUp(orgId, bookingId, token);
  if (!followUp || !token) notFound();
  const { page, look = null, acceptedName, payUrl, charge } = followUp;
  const accept = { action: `/api/f/${orgId}/${bookingId}/accept?token=${encodeURIComponent(token)}`, acceptedName, payUrl: payUrl ?? null, charge };
  if (page.blocks)
    return (
      <div className={`plan-page ${font.variable}`} style={lookStyle(look)}>
        <PlanPage page={page} look={look} {...accept} />
      </div>
    );
  return (
    <div className="pw-app flex min-h-svh flex-col">
      <header className="border-b border-pw-line px-5 py-4">
        <span className="font-serif text-xl break-words text-pw-ink">{page.from}</span>
      </header>
      <main id="main" className="mx-auto w-full max-w-2xl min-w-0 flex-1 p-5 sm:py-10">
        <FollowUpView page={page}>
          <AcceptForm {...accept} />
        </FollowUpView>
      </main>
    </div>
  );
}
