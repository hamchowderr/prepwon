import { fluentCrmStore } from "@prepwon/db";
import type { FluentCrmSetup } from "./fluentcrm";
import { services } from "./services";
import { siteFetch } from "@/lib/server/site-fetch";

/** One company's FluentCRM, with its own database and this server's secret. */
export async function fluentCrmSetup(orgId: string, userId: string): Promise<FluentCrmSetup> {
  const { config, control } = await services();
  return { orgId, userId, secret: config.authSecret, store: fluentCrmStore(await control.openOrgDb(orgId)), fetch: siteFetch };
}
