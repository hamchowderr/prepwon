"use server";

import type { PastWork } from "@prepwon/domain";
import { headers } from "next/headers";
import { type PastWorkResult, savePastWork } from "@/lib/server/past-work";
import { requireOrg } from "@/lib/server/session";

/** Saves the org's list of finished work. The API server lets owners only. */
export async function savePastWorkAction(work: PastWork[]): Promise<PastWorkResult> {
  const { org } = await requireOrg();
  return savePastWork(org.id, (await headers()).get("cookie"), work);
}
