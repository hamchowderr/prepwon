"use server";

import type { KeepKey } from "@prepwon/domain";
import { headers } from "next/headers";
import { type KeepsResult, saveKeeps } from "@/lib/server/keeps";
import { requireOrg } from "@/lib/server/session";

/** Saves the org's answers on accounts, data, cancelling and cover. The API server lets owners only. */
export async function saveKeepsAction(answers: Record<KeepKey, string>): Promise<KeepsResult> {
  const { org } = await requireOrg();
  return saveKeeps(org.id, (await headers()).get("cookie"), answers);
}
