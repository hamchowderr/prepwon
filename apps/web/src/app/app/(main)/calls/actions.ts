"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { type AddedBot, addBot, type RemovedCalls, removeCalls } from "@/lib/server/calls";
import { requireOrg } from "@/lib/server/session";

/** Adds a meeting bot to a call that has none. */
export async function addCallBot(bookingId: string): Promise<AddedBot> {
  const { org } = await requireOrg();
  const added = await addBot(org.id, String(bookingId), (await headers()).get("cookie"));
  revalidatePath("/app/calls");
  return added;
}

/** Takes calls off the lists, or with `undo` puts them back. */
export async function removeCallCards(ids: string[], options: { notSales?: boolean; undo?: boolean }): Promise<RemovedCalls> {
  const { org } = await requireOrg();
  const removed = await removeCalls(org.id, ids.map(String), { notSales: options.notSales === true, undo: options.undo === true }, (await headers()).get("cookie"));
  revalidatePath("/app/calls");
  return removed;
}
