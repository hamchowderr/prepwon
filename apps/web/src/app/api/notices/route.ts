import { markNoticesSeen, noticesFor } from "@/lib/server/notices";
import { requestOrg } from "@/lib/server/request-org";
import { services } from "@/lib/server/services";

export const dynamic = "force-dynamic";

/** The signed-in member's newest notices. */
export async function GET(request: Request): Promise<Response> {
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  const db = await (await services()).control.openOrgDb(found.org.id);
  return Response.json({ notices: await noticesFor(db, found.user.id) }, { headers: { "cache-control": "no-store" } });
}

/** Marks the notices read, up to the newest one the member was shown. */
export async function POST(request: Request): Promise<Response> {
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  const body = (await request.json().catch(() => null)) as { newest?: unknown } | null;
  if (typeof body?.newest !== "string") return Response.json({ error: "invalid" }, { status: 400 });
  const db = await (await services()).control.openOrgDb(found.org.id);
  await markNoticesSeen(db, found.user.id, body.newest);
  return new Response(null, { status: 204 });
}
