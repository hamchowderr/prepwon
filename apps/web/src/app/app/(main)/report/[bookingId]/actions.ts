"use server";

import { type OutcomeErrors, type OutcomeFields, parseOutcome } from "@prepwon/domain";
import { revalidatePath } from "next/cache";
import { saveOutcome } from "@/lib/server/deals";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export type OutcomeState = { errors: OutcomeErrors; fields: OutcomeFields; saved: boolean };

/** Records how a call went, for a booking in the signed-in user's organisation. */
export async function recordOutcome(prev: OutcomeState, form: FormData): Promise<OutcomeState> {
  const { user, org } = await requireOrg();
  const bookingId = String(form.get("bookingId") ?? "");
  const fields: OutcomeFields = {
    stage: String(form.get("stage") ?? ""),
    reason: String(form.get("reason") ?? ""),
    nextStep: String(form.get("nextStep") ?? ""),
    nextAt: String(form.get("nextAt") ?? ""),
    value: String(form.get("value") ?? ""),
  };
  const parsed = parseOutcome(fields);
  if (!parsed.ok) return { errors: parsed.errors, fields, saved: false };
  const { control } = await services();
  const saved = await saveOutcome(await control.openOrgDb(org.id), bookingId, parsed.outcome, user.id);
  if (!saved) return { ...prev, errors: { stage: "This call is no longer here." }, fields, saved: false };
  revalidatePath(`/app/report/${bookingId}`);
  revalidatePath("/app/deals");
  return { errors: {}, fields, saved: true };
}
