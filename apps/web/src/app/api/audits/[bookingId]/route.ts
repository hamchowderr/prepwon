import { forwardAudit } from "./repo";

export const dynamic = "force-dynamic";

/** Saves the rep's numbers and choices for a booking's lead leak audit. */
export async function PUT(request: Request, { params }: { params: Promise<{ bookingId: string }> }) {
  return forwardAudit(request, (await params).bookingId);
}
