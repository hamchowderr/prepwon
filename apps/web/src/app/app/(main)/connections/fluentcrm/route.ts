import { cookies } from "next/headers";
import { FLUENTCRM_BACK, FLUENTCRM_COOKIE, finishFluentCrm } from "@/lib/server/fluentcrm";
import { fluentCrmSetup } from "@/lib/server/fluentcrm-setup";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Where WordPress's approval page returns an owner. Its address holds a password, so the answer is always a move to a clean one. */
export async function GET(request: Request) {
  const { org, user } = await requireOrg();
  const { config } = await services();
  const jar = await cookies();
  const cookie = jar.get(FLUENTCRM_COOKIE)?.value;
  jar.delete({ name: FLUENTCRM_COOKIE, path: FLUENTCRM_BACK });
  const to = async () => {
    if (org.role !== "owner") return "error=owner";
    try {
      const failed = await finishFluentCrm(await fluentCrmSetup(org.id, user.id), new URL(request.url).searchParams, cookie);
      return failed ? `error=fluentcrm&why=${failed}` : "back=fluentcrm";
    } catch {
      console.error("[connections] FluentCRM could not be saved");
      return "error=fluentcrm&why=failed";
    }
  };
  return new Response(null, {
    status: 303,
    headers: { location: `${config.baseURL}/app/connections?${await to()}`, "referrer-policy": "no-referrer", "cache-control": "no-store" },
  });
}
