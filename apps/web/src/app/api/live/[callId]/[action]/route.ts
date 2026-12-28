import { forward, safeId } from "@/lib/server/api";
import { requestOrg } from "@/lib/server/request-org";

export const dynamic = "force-dynamic";

/** The rep's live call: `view` (now), `stream` (server-sent events) and the switches `math` and `better` (show the prospect the numbers, or the before and after). */
const PATHS = { view: "live", stream: "live/stream", math: "math", better: "better" } as const;
type Action = keyof typeof PATHS;

async function handle(request: Request, { params }: { params: Promise<{ callId: string; action: string }> }): Promise<Response> {
  const { callId, action } = await params;
  if (!safeId(callId) || !(action in PATHS)) return Response.json({ error: "not_found" }, { status: 404 });
  const wantPost = action === "math" || action === "better";
  if ((request.method === "POST") !== wantPost) return Response.json({ error: "method_not_allowed" }, { status: 405 });
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  const { org } = found;
  return forward(`/orgs/${org.id}/calls/${callId}/${PATHS[action as Action]}`, {
    method: request.method,
    cookie: request.headers.get("cookie"),
    body: wantPost ? await request.text() : undefined,
    signal: request.signal,
  });
}

export { handle as GET, handle as POST };
