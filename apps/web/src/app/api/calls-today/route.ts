import { callsBetween } from "@/lib/server/calls";
import { requestOrg } from "@/lib/server/request-org";
import { services } from "@/lib/server/services";

export const dynamic = "force-dynamic";

/** The signed-in rep's calls between two times, for the desktop app to ask which one just started. The app knows when the rep's day starts. */
export async function GET(request: Request): Promise<Response> {
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  const query = new URL(request.url).searchParams;
  const [from, to] = [new Date(query.get("from") ?? ""), new Date(query.get("to") ?? "")];
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return Response.json({ error: "invalid" }, { status: 400 });
  const db = await (await services()).control.openOrgDb(found.org.id);
  return Response.json({ calls: await callsBetween(db, found.user.id, from, to) }, { headers: { "cache-control": "no-store" } });
}
