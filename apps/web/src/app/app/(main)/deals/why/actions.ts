"use server";

import { whyBookedStore } from "@prepwon/db";
import { revalidatePath } from "next/cache";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

/** The longest reason kept: a few sentences. */
const MAX_REASON = 400;

/** Saves the rep's wording of why an owner booked, or takes it off the list with null. Gives what went wrong, or null. */
export async function changeReason(bookingId: string, typed: string | null): Promise<string | null> {
  const { user, org } = await requireOrg();
  const reason = typed === null ? null : String(typed).trim();
  if (reason === "") return "Write the reason, or remove it from the list.";
  if (reason && reason.length > MAX_REASON) return `Keep it under ${MAX_REASON} characters.`;
  const { control } = await services();
  const done = await whyBookedStore(await control.openOrgDb(org.id)).change(String(bookingId), reason, user.id);
  revalidatePath("/app/deals/why");
  return done ? null : "This call is no longer on the list.";
}
