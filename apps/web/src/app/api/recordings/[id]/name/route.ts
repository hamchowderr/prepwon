import { forward } from "@/lib/server/api";
import { requestOrg } from "@/lib/server/request-org";

export const dynamic = "force-dynamic";

/** The desktop app says who a call with no booking was with, once it is recorded. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  return forward(`/orgs/${found.org.id}/recordings/${encodeURIComponent((await params).id)}/name`, {
    method: "POST",
    cookie: request.headers.get("cookie"),
    body: await request.text(),
    signal: request.signal,
  });
}
