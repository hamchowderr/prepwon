import { forward } from "@/lib/server/api";
import { requestOrg } from "@/lib/server/request-org";

export const dynamic = "force-dynamic";

/** Starts a practice call with an owner made up from an industry: a LiveKit room, the token that joins it, and who the owner is. */
export async function POST(request: Request): Promise<Response> {
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  return forward(`/orgs/${found.org.id}/practice`, {
    method: "POST",
    cookie: request.headers.get("cookie"),
    body: await request.text(),
    signal: request.signal,
  });
}
