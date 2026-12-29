import { forward, safeId } from "@/lib/server/api";
import { requestOrg } from "@/lib/server/request-org";

export const FOLLOW_UP_ACTIONS = ["draft", "publish", "email", "paid", "unpaid"] as const;
type FollowUpAction = (typeof FOLLOW_UP_ACTIONS)[number];

/** Passes the rep's follow-up request to the API server for their own organisation. */
export async function forwardFollowUp(request: Request, bookingId: string, action?: FollowUpAction): Promise<Response> {
  if (!safeId(bookingId)) return Response.json({ error: "not_found" }, { status: 404 });
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  const { org } = found;
  const hasBody = request.method === "PUT";
  return forward(`/orgs/${org.id}/follow-ups/${bookingId}${action ? `/${action}` : ""}`, {
    method: request.method,
    cookie: request.headers.get("cookie"),
    body: hasBody ? await request.text() : undefined,
    signal: request.signal,
  });
}
