"use server";

import type { PageLook } from "@prepwon/domain";
import { headers } from "next/headers";
import type { SiteLook } from "@/lib/page-look";
import { type LookResult, readSiteLook, saveLook } from "@/lib/server/look";
import { requireOrg } from "@/lib/server/session";

/** Saves how the org's prospect pages look. The API server lets owners only. */
export async function saveLookAction(look: PageLook): Promise<LookResult<{ look: PageLook }>> {
  const { org } = await requireOrg();
  return saveLook(org.id, (await headers()).get("cookie"), look);
}

/** The logo and colours the org's own website shows. Saves nothing. */
export async function readLookAction(): Promise<LookResult<SiteLook>> {
  const { org } = await requireOrg();
  return readSiteLook(org.id, (await headers()).get("cookie"));
}
