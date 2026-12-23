import { bookedCall } from "@/lib/server/calls";
import { guestPicture } from "@/lib/server/guest-picture";
import { requestOrg } from "@/lib/server/request-org";
import { services } from "@/lib/server/services";

export const dynamic = "force-dynamic";

const DAY = { "cache-control": "private, max-age=86400" };

/** The picture of a call's guest, kept by the browser for a day; 404 when there is none. */
export async function GET(request: Request, { params }: { params: Promise<{ bookingId: string }> }): Promise<Response> {
  const { bookingId } = await params;
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  const call = await bookedCall(await (await services()).control.openOrgDb(found.org.id), bookingId);
  const picture = call && (await guestPicture(call.prospect));
  if (!picture) return new Response(null, { status: 404, headers: DAY });
  return new Response(picture.bytes, { headers: { ...DAY, "content-type": picture.type, "x-content-type-options": "nosniff" } });
}
