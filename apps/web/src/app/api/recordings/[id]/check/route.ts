import { forward } from "@/lib/server/api";
import { requestOrg } from "@/lib/server/request-org";

export const dynamic = "force-dynamic";

/** The desktop app asks whether a recording that is over is saved, and whether its notes are ready. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  return forward(`/orgs/${found.org.id}/recordings/${encodeURIComponent((await params).id)}/check`, {
    method: "POST",
    cookie: request.headers.get("cookie"),
    body: await request.text(),
    signal: request.signal,
  });
}
