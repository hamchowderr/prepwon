import { forward, safeId } from "@/lib/server/api";
import { requestOrg } from "@/lib/server/request-org";

export const dynamic = "force-dynamic";

async function pass(request: Request, { params }: { params: Promise<{ bookingId: string }> }): Promise<Response> {
  const { bookingId } = await params;
  if (!safeId(bookingId)) return Response.json({ error: "not_found" }, { status: 404 });
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  return forward(`/orgs/${found.org.id}/bookings/${bookingId}/recording`, { method: request.method, cookie: request.headers.get("cookie"), signal: request.signal });
}

/** A real call's recording: an address that plays it for a while. */
export const GET = pass;
/** Deletes the recording for good. The server lets only an owner. */
export const DELETE = pass;
