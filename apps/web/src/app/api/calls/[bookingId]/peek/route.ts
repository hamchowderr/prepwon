import { callPeek } from "@/lib/server/call-card";
import { requestOrg } from "@/lib/server/request-org";
import { services } from "@/lib/server/services";

export const dynamic = "force-dynamic";

/** The words behind a call card's items: its questions, problems, notes and follow-up. */
export async function GET(request: Request, { params }: { params: Promise<{ bookingId: string }> }): Promise<Response> {
  const { bookingId } = await params;
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  const db = await (await services()).control.openOrgDb(found.org.id);
  const peek = await callPeek(db, bookingId, { userId: found.user.id, owner: found.org.role === "owner" });
  return peek ? Response.json(peek, { headers: { "cache-control": "no-store" } }) : Response.json({ error: "not_found" }, { status: 404 });
}
