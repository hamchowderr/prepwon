import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LiveRoom } from "@/components/app/live-room";
import { secondaryAction } from "@/components/app/parts";
import type { RepView } from "@/lib/live";
import { forward, safeId } from "@/lib/server/api";
import { requireOrg } from "@/lib/server/session";

export const metadata: Metadata = { title: "Live Call" };
export const dynamic = "force-dynamic";

/** One live call, full screen with no sidebar; updates stream in from the API server. */
export default async function LiveCallRoomPage({ params }: { params: Promise<{ callId: string }> }) {
  const { callId } = await params;
  if (!safeId(callId)) notFound();
  const { org } = await requireOrg();
  const res = await forward(`/orgs/${org.id}/calls/${callId}/live`, { cookie: (await headers()).get("cookie") });
  if (res.status === 404) notFound();
  if (!res.ok) {
    return (
      <main id="main" className="mx-auto flex min-h-svh max-w-xl flex-col justify-center gap-4 p-6">
        <h1 className="m-0 font-serif text-3xl text-pw-ink">The Live Call Didn&apos;t Load</h1>
        <p className="m-0 text-pw-ink2">The live call service did not answer. Reload in a moment; the call keeps recording meanwhile.</p>
        <Link href="/app/live" className={secondaryAction}>
          Back To Live Calls
        </Link>
      </main>
    );
  }
  return <LiveRoom callId={callId} initial={(await res.json()) as RepView} />;
}
