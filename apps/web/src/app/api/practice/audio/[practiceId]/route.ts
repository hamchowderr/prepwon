import { forward, safeId } from "@/lib/server/api";
import { requestOrg } from "@/lib/server/request-org";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ practiceId: string }> };

async function pass(request: Request, { params }: Params): Promise<Response> {
  const { practiceId } = await params;
  if (!safeId(practiceId)) return Response.json({ error: "not_found" }, { status: 404 });
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  return forward(`/orgs/${found.org.id}/practice/${practiceId}/audio`, { method: request.method, cookie: request.headers.get("cookie"), signal: request.signal });
}

/** A practice call's sound: where it stands, and an address that plays it for an hour. */
export const GET = pass;
/** Deletes the sound for good. */
export const DELETE = pass;
