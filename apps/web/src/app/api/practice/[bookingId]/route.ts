import { forward, safeId } from "@/lib/server/api";
import { requestOrg } from "@/lib/server/request-org";

export const dynamic = "force-dynamic";

/** Starts a practice call for a booking: ThunderPhone's browser key and a one-time code. */
export async function POST(request: Request, { params }: { params: Promise<{ bookingId: string }> }): Promise<Response> {
  const { bookingId } = await params;
  if (!safeId(bookingId)) return Response.json({ error: "not_found" }, { status: 404 });
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  return forward(`/orgs/${found.org.id}/bookings/${bookingId}/practice`, {
    method: "POST",
    cookie: request.headers.get("cookie"),
    signal: request.signal,
  });
}
