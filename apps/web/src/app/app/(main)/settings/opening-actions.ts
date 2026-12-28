"use server";

import type { OpeningKey } from "@prepwon/domain";
import { headers } from "next/headers";
import { type OpeningResult, saveOpening } from "@/lib/server/opening";
import { requireOrg } from "@/lib/server/session";

/** Saves the lines the team's reps open a call with. The API server lets owners only. */
export async function saveOpeningAction(lines: Record<OpeningKey, string>): Promise<OpeningResult> {
  const { org } = await requireOrg();
  return saveOpening(org.id, (await headers()).get("cookie"), lines);
}
