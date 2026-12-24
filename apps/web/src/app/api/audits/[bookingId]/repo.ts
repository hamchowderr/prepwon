import { forward, safeId } from "@/lib/server/api";
import { requestOrg } from "@/lib/server/request-org";

/** Passes the rep's audit request to the API server for their own organisation. */
export async function forwardAudit(request: Request, bookingId: string, action?: "make" | "publish"): Promise<Response> {
  if (!safeId(bookingId)) return Response.json({ error: "not_found" }, { status: 404 });
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  return forward(`/orgs/${found.org.id}/audits/${bookingId}${action ? `/${action}` : ""}`, {
    method: request.method,
    cookie: request.headers.get("cookie"),
    body: request.method === "PUT" ? await request.text() : undefined,
    signal: request.signal,
  });
}
