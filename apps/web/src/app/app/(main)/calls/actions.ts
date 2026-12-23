"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { type AddedBot, addBot } from "@/lib/server/calls";
import { requireOrg } from "@/lib/server/session";

/** Adds a meeting bot to a call that has none. */
export async function addCallBot(bookingId: string): Promise<AddedBot> {
  const { org } = await requireOrg();
  const added = await addBot(org.id, String(bookingId), (await headers()).get("cookie"));
  revalidatePath("/app/calls");
  return added;
}
