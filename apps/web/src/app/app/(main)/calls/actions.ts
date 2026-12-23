"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { type AddedBot, addBot } from "@/lib/server/calls";
import { requireOrg } from "@/lib/server/session";

/** Adds a meeting bot to a call that has none; `meetingUrl` is the link to join when the call has no usable one. */
export async function addCallBot(bookingId: string, meetingUrl?: string): Promise<AddedBot> {
  const { org } = await requireOrg();
  const added = await addBot(org.id, String(bookingId), meetingUrl === undefined ? undefined : String(meetingUrl), (await headers()).get("cookie"));
  revalidatePath("/app/calls");
  return added;
}
