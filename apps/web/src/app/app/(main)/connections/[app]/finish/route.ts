import { notFound } from "next/navigation";
import { finishChatConnect } from "@/lib/server/notice-channels";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Where a Slack or Discord sign-in returns, by way of the API server. Its address holds a one-time code, so the answer is always a move to a clean one. */
export async function GET(request: Request, { params }: { params: Promise<{ app: string }> }) {
  const { app } = await params;
  if (app !== "slack" && app !== "discord") notFound();
  await requireOrg();
  const { config } = await services();
  const done = await finishChatConnect(app, new URL(request.url).searchParams, request.headers.get("cookie"));
  return new Response(null, {
    status: 303,
    headers: {
      location: "next" in done ? done.next : `${config.baseURL}/app/connections?${app}=${done.result}`,
      "referrer-policy": "no-referrer",
      "cache-control": "no-store",
    },
  });
}
