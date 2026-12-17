import { signedInUser } from "@prepwon/auth";
import { forward, safeId } from "@/lib/server/api";
import { services } from "@/lib/server/services";
import { currentOrg } from "@/lib/server/setup";

export const dynamic = "force-dynamic";

/** The rep's live call: `view` (now), `stream` (server-sent events) and `math` (show the prospect the numbers). */
const PATHS = { view: "live", stream: "live/stream", math: "math" } as const;
type Action = keyof typeof PATHS;

async function handle(request: Request, { params }: { params: Promise<{ callId: string; action: string }> }): Promise<Response> {
  const { callId, action } = await params;
  if (!safeId(callId) || !(action in PATHS)) return Response.json({ error: "not_found" }, { status: 404 });
  const wantPost = action === "math";
  if ((request.method === "POST") !== wantPost) return Response.json({ error: "method_not_allowed" }, { status: 405 });
  const { auth, control } = await services();
  const user = await signedInUser(auth, request.headers);
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const org = await currentOrg(control, user.id);
  if (!org) return Response.json({ error: "not_found" }, { status: 404 });
  return forward(`/orgs/${org.id}/calls/${callId}/${PATHS[action as Action]}`, {
    method: request.method,
    cookie: request.headers.get("cookie"),
    body: wantPost ? await request.text() : undefined,
    signal: request.signal,
  });
}

export { handle as GET, handle as POST };
