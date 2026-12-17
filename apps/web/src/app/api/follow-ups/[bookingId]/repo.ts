import { signedInUser } from "@prepwon/auth";
import { forward, safeId } from "@/lib/server/api";
import { services } from "@/lib/server/services";
import { currentOrg } from "@/lib/server/setup";

/** Passes the rep's follow-up request to the API server for their own organisation. */
export async function forwardFollowUp(request: Request, bookingId: string, action?: "draft" | "publish" | "email"): Promise<Response> {
  if (!safeId(bookingId)) return Response.json({ error: "not_found" }, { status: 404 });
  const { auth, control } = await services();
  const user = await signedInUser(auth, request.headers);
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const org = await currentOrg(control, user.id);
  if (!org) return Response.json({ error: "not_found" }, { status: 404 });
  const hasBody = request.method === "PUT";
  return forward(`/orgs/${org.id}/follow-ups/${bookingId}${action ? `/${action}` : ""}`, {
    method: request.method,
    cookie: request.headers.get("cookie"),
    body: hasBody ? await request.text() : undefined,
    signal: request.signal,
  });
}
