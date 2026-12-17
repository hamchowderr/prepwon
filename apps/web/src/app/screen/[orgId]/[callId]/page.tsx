import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProspectScreen } from "@/components/prospect-screen";
import type { ProspectView } from "@/lib/live";
import { forward, safeId } from "@/lib/server/api";

export const metadata: Metadata = { title: "Your Numbers", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** The page the rep shares with the prospect during the call. The link's token is the only key. */
export default async function ProspectScreenPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgId: string; callId: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { orgId, callId } = await params;
  const { token } = await searchParams;
  if (!safeId(orgId) || !safeId(callId) || !token) notFound();
  const res = await forward(`/orgs/${orgId}/calls/${callId}/screen?token=${encodeURIComponent(token)}`, {});
  if (res.status === 401 || res.status === 404) notFound();
  const initial = res.ok ? ((await res.json()) as ProspectView) : null;
  const stream = `/api/screen/${orgId}/${callId}?stream=1&token=${encodeURIComponent(token)}`;
  return <ProspectScreen stream={stream} initial={initial} />;
}
