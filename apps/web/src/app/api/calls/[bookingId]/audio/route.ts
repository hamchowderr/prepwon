import { forward, safeId } from "@/lib/server/api";
import { requestOrg } from "@/lib/server/request-org";

export const dynamic = "force-dynamic";

/** Passes an audio file of a call recorded elsewhere to the API server, which answers its transcript and keeps neither. */
export async function POST(request: Request, { params }: { params: Promise<{ bookingId: string }> }): Promise<Response> {
  const { bookingId } = await params;
  if (!safeId(bookingId)) return Response.json({ error: "not_found" }, { status: 404 });
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  return forward(`/orgs/${found.org.id}/bookings/${bookingId}/audio`, { method: "POST", cookie: request.headers.get("cookie"), body: request.body ?? "", signal: request.signal });
}
