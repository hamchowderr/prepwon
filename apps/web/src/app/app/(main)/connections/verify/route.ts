import { cookies } from "next/headers";
import { composioFromEnv, CONNECT_COOKIE, finishLink } from "@/lib/server/connections";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Composio's verifier address: a tool's sign-in returns here, and connects only for the owner whose browser started it. */
export async function GET(request: Request) {
  const { org } = await requireOrg();
  const { config } = await services();
  const jar = await cookies();
  const started = jar.get(CONNECT_COOKIE)?.value;
  jar.delete({ name: CONNECT_COOKIE, path: "/app/connections" });
  const to = async () => {
    if (org.role !== "owner") return "error=owner";
    try {
      const provider = await finishLink(composioFromEnv(), org.id, started, new URL(request.url).searchParams.get("session_uri"));
      return provider ? `back=${provider}` : "error=unfinished";
    } catch (error) {
      console.error("[connections] A sign-in could not be finished", error instanceof Error ? error.message : error);
      return "error=unfinished";
    }
  };
  return new Response(null, {
    status: 303,
    headers: { location: `${config.baseURL}/app/connections?${await to()}`, "referrer-policy": "no-referrer", "cache-control": "no-store" },
  });
}
