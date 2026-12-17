import { forward, safeId } from "@/lib/server/api";

export const dynamic = "force-dynamic";

/** The prospect accepts the follow-up page. The link's token is checked by the API server. */
export async function POST(request: Request, { params }: { params: Promise<{ orgId: string; bookingId: string }> }) {
  const { orgId, bookingId } = await params;
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!safeId(orgId) || !safeId(bookingId) || !token) return Response.json({ error: "not_found" }, { status: 404 });
  return forward(`/follow-up/${orgId}/${bookingId}/accept?token=${encodeURIComponent(token)}`, { method: "POST", body: await request.text() });
}
