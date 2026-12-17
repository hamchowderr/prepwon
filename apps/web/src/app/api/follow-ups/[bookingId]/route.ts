import { forwardFollowUp } from "./repo";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ bookingId: string }> };

/** The rep's follow-up page for a booking: read it (GET) or save an edit (PUT). */
export async function GET(request: Request, { params }: Ctx) {
  return forwardFollowUp(request, (await params).bookingId);
}

export async function PUT(request: Request, { params }: Ctx) {
  return forwardFollowUp(request, (await params).bookingId);
}
