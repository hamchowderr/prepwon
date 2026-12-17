import { forwardFollowUp } from "../repo";

export const dynamic = "force-dynamic";

/** Writes the follow-up page (`draft`) or makes its link work (`publish`). */
export async function POST(request: Request, { params }: { params: Promise<{ bookingId: string; action: string }> }) {
  const { bookingId, action } = await params;
  if (action !== "draft" && action !== "publish") return Response.json({ error: "not_found" }, { status: 404 });
  return forwardFollowUp(request, bookingId, action);
}
