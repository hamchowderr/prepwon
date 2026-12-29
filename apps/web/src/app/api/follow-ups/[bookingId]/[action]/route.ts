import { FOLLOW_UP_ACTIONS, forwardFollowUp } from "../repo";

export const dynamic = "force-dynamic";

/** Writes the follow-up page (`draft`), makes its link work (`publish`) writes the follow-up email (`email`), or records whether the client paid (`paid`, `unpaid`). */
export async function POST(request: Request, { params }: { params: Promise<{ bookingId: string; action: string }> }) {
  const { bookingId, action: asked } = await params;
  const action = FOLLOW_UP_ACTIONS.find((a) => a === asked);
  if (!action) return Response.json({ error: "not_found" }, { status: 404 });
  return forwardFollowUp(request, bookingId, action);
}
