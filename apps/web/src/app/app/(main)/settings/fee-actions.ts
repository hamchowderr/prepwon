"use server";

import type { AuditFee } from "@prepwon/domain";
import { headers } from "next/headers";
import { type FeeResult, saveAuditFee } from "@/lib/server/audit-fee";
import { requireOrg } from "@/lib/server/session";

/** Saves what the org charges for an audit, or that it charges nothing. The API server lets owners only. */
export async function saveFeeAction(fee: AuditFee | null): Promise<FeeResult> {
  const { org } = await requireOrg();
  return saveAuditFee(org.id, (await headers()).get("cookie"), fee);
}
