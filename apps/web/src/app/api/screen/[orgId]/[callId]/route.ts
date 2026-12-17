import { forward, safeId } from "@/lib/server/api";

export const dynamic = "force-dynamic";

/**
 * The prospect's screen: what they said, only while the rep shows the math.
 * The link's token is checked by the API server; `?stream=1` streams changes.
 */
export async function GET(request: Request, { params }: { params: Promise<{ orgId: string; callId: string }> }): Promise<Response> {
  const { orgId, callId } = await params;
  const url = new URL(request.url);
  const token = url.searchParams.get("token") ?? "";
  if (!safeId(orgId) || !safeId(callId) || !token) return Response.json({ error: "not_found" }, { status: 404 });
  const path = url.searchParams.get("stream") ? "screen/stream" : "screen";
  return forward(`/orgs/${orgId}/calls/${callId}/${path}?token=${encodeURIComponent(token)}`, { signal: request.signal });
}
