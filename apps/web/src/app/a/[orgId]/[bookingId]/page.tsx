import type { Metadata } from "next";
import { headers } from "next/headers";
import { Hanken_Grotesk } from "next/font/google";
import { notFound } from "next/navigation";
import { cache } from "react";
import { AuditPage } from "@/components/audit/audit-page";
import type { PublicAudit } from "@/lib/audit";
import { lookStyle } from "@/lib/page-look";
import { forward, safeId } from "@/lib/server/api";

const font = Hanken_Grotesk({ subsets: ["latin"], display: "swap", variable: "--font-plan" });

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ orgId: string; bookingId: string }>;
  searchParams: Promise<{ token?: string; draft?: string }>;
};

/** The audit for a valid link, else null. `draft=1` shows someone signed in at the agency what is not shared yet. */
const loadAudit = cache(async (orgId: string, bookingId: string, token: string | undefined, draft: boolean): Promise<PublicAudit | null> => {
  if (!safeId(orgId) || !safeId(bookingId) || !token) return null;
  const res = await forward(`/audit/${orgId}/${bookingId}?token=${encodeURIComponent(token)}${draft ? "&draft=1" : ""}`, { cookie: (await headers()).get("cookie") });
  return res.ok ? ((await res.json()) as PublicAudit) : null;
});

const load = async ({ params, searchParams }: Props) => {
  const { orgId, bookingId } = await params;
  const { token, draft } = await searchParams;
  return loadAudit(orgId, bookingId, token, draft === "1");
};

/** The link's preview names the agency that sent it, not prepwon. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const from = (await load(props))?.page.from;
  const title = from ? `Your Lead Leak Audit From ${from}` : "Your Lead Leak Audit";
  const description = "What we checked from first contact to booked job, what we found and what to fix first.";
  return {
    title: { absolute: title },
    description,
    openGraph: { type: "website", title, description, ...(from && { siteName: from }) },
    twitter: { card: "summary", title, description },
    robots: { index: false, follow: false },
  };
}

/** The lead leak audit an owner gets after the call. The link's token is the only key. */
export default async function AuditPublicPage(props: Props) {
  const audit = await load(props);
  if (!audit) notFound();
  return (
    <div className={`plan-page ${font.variable}`} style={lookStyle(audit.look)}>
      <AuditPage page={audit.page} look={audit.look} />
    </div>
  );
}
