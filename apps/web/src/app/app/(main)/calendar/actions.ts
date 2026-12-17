"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isPlatform } from "@/lib/calendars";
import { removeCalendar, startConnect } from "@/lib/server/calendars";
import { requireOrg } from "@/lib/server/session";

/** Pages that show calendars; `from` sends the rep back to the one they used. */
function backTo(form: FormData): "/app/calendar" | "/app/connections" {
  return form.get("from") === "connections" ? "/app/connections" : "/app/calendar";
}

/** Sends the rep to Google's (or Microsoft's) sign-in for their own calendar. */
export async function connectCalendar(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const platform = String(form.get("platform") ?? "");
  if (!isPlatform(platform)) redirect(`${backTo(form)}?calendar=failed`);
  const started = await startConnect(org.id, platform, (await headers()).get("cookie"));
  if ("error" in started) {
    console.error(`[calendar] Sign-in for ${platform} did not start: ${started.error}`);
    redirect(`${backTo(form)}?calendar=failed`);
  }
  redirect(started.url);
}

/** Disconnects one calendar; the meetings on it lose their bots. */
export async function disconnectCalendar(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const id = String(form.get("calendar") ?? "");
  const removed = await removeCalendar(org.id, id, (await headers()).get("cookie"));
  revalidatePath("/app/calendar");
  revalidatePath("/app/connections");
  redirect(`${backTo(form)}?calendar=${"error" in removed ? "failed" : "removed"}`);
}
