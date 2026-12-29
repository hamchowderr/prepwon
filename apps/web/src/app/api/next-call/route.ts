import { nextCall } from "@/lib/server/calls";
import { requestOrg } from "@/lib/server/request-org";
import { services } from "@/lib/server/services";

export const dynamic = "force-dynamic";

/** The signed-in rep's next call, for the desktop app's menu by the clock. */
export async function GET(request: Request): Promise<Response> {
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  const db = await (await services()).control.openOrgDb(found.org.id);
  return Response.json({ call: await nextCall(db, found.user.id) }, { headers: { "cache-control": "no-store" } });
}
