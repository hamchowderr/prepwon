"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import type { RecordBy } from "@/lib/call-name";
import { type AddedBot, addBot, type RemovedCalls, removeCalls, setRecordBy } from "@/lib/server/calls";
import { requireOrg } from "@/lib/server/session";

/** Adds a meeting bot to a call that has none. */
export async function addCallBot(bookingId: string): Promise<AddedBot> {
  const { org } = await requireOrg();
  const added = await addBot(org.id, String(bookingId), (await headers()).get("cookie"));
  revalidatePath("/app/calls");
  return added;
}

/** Sets how a call is recorded: by the bot, on the rep's computer, or not at all. */
export async function chooseRecordBy(bookingId: string, by: RecordBy): Promise<AddedBot> {
  const { org } = await requireOrg();
  const set = await setRecordBy(org.id, String(bookingId), by, (await headers()).get("cookie"));
  revalidatePath("/app/calls");
  return set;
}

/** Takes calls off the lists, or with `undo` puts them back. */
export async function removeCallCards(ids: string[], options: { notSales?: boolean; undo?: boolean }): Promise<RemovedCalls> {
  const { org } = await requireOrg();
  const removed = await removeCalls(org.id, ids.map(String), { notSales: options.notSales === true, undo: options.undo === true }, (await headers()).get("cookie"));
  revalidatePath("/app/calls");
  return removed;
}
