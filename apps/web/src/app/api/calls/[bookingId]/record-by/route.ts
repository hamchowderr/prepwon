import { setRecordBy } from "@/lib/server/calls";
import { requestOrg } from "@/lib/server/request-org";

export const dynamic = "force-dynamic";

/** The desktop app's answer to a call it noticed: the meeting bot, or no recording. Recording on the computer starts at /api/recordings. */
export async function POST(request: Request, { params }: { params: Promise<{ bookingId: string }> }): Promise<Response> {
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  const { by } = (await request.json().catch(() => ({}))) as { by?: unknown };
  if (by !== "bot" && by !== "off") return Response.json({ error: "invalid" }, { status: 400 });
  const done = await setRecordBy(found.org.id, (await params).bookingId, by, request.headers.get("cookie"));
  return "error" in done ? Response.json({ error: "failed", message: done.error }, { status: 409 }) : Response.json(done);
}
