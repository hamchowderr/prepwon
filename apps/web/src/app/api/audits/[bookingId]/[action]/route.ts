import { forwardAudit } from "../repo";

export const dynamic = "force-dynamic";

/** Makes the audit from the report and the call (`make`), or makes its link show it (`publish`). */
export async function POST(request: Request, { params }: { params: Promise<{ bookingId: string; action: string }> }) {
  const { bookingId, action } = await params;
  if (action !== "make" && action !== "publish") return Response.json({ error: "not_found" }, { status: 404 });
  return forwardAudit(request, bookingId, action);
}
