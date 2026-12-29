import { forward } from "@/lib/server/api";
import { requestOrg } from "@/lib/server/request-org";

export const dynamic = "force-dynamic";

/** Lets the desktop app record a call: answers with a token for that one recording. */
export async function POST(request: Request): Promise<Response> {
  const found = await requestOrg(request);
  if ("error" in found) return found.error;
  return forward(`/orgs/${found.org.id}/recordings`, {
    method: "POST",
    cookie: request.headers.get("cookie"),
    body: await request.text(),
    signal: request.signal,
  });
}
