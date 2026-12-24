import { finishConnect } from "@/lib/server/calendars";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Where a calendar sign-in returns, by way of the API server. Its address holds a one-time code, so the answer is always a move to a clean one. */
export async function GET(request: Request) {
  await requireOrg();
  const { config } = await services();
  const q = new URL(request.url).searchParams;
  const result = await finishConnect(q.get("state"), q.get("code"), request.headers.get("cookie"));
  return new Response(null, {
    status: 303,
    headers: { location: `${config.baseURL}/app/calendar?calendar=${result}`, "referrer-policy": "no-referrer", "cache-control": "no-store" },
  });
}
