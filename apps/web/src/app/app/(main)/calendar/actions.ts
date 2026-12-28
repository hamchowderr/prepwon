"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isPlatform, isSkipScope } from "@/lib/calendars";
import { removeCalendar, setSales, setSkip, startConnect } from "@/lib/server/calendars";
import { requireOrg } from "@/lib/server/session";

/** Pages that show calendars; `from` sends the rep back to the one they used. */
function backTo(form: FormData, result: string): string {
  if (form.get("from") === "setup") return `/app/setup/calendar?calendar=${result}`;
  if (form.get("from") !== "connections") return `/app/calendar?calendar=${result}`;
  const platform = String(form.get("platform") ?? "");
  return `/app/connections?${isPlatform(platform) ? `open=${platform}&` : ""}calendar=${result}`;
}

/** Sends the rep to Google's (or Microsoft's) sign-in for their own calendar. */
export async function connectCalendar(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const platform = String(form.get("platform") ?? "");
  if (!isPlatform(platform)) redirect(backTo(form, "failed"));
  const started = await startConnect(org.id, platform, (await headers()).get("cookie"));
  if ("error" in started) {
    console.error(`[calendar] Sign-in for ${platform} did not start: ${started.error}`);
    redirect(backTo(form, "failed"));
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
  redirect(backTo(form, "error" in removed ? "not-removed" : "removed"));
}

/** Skips a meeting's bot (or every meeting in its series), or brings it back. */
export async function skipMeeting(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const scope = String(form.get("scope") ?? "");
  if (!isSkipScope(scope)) redirect("/app/calendar?calendar=skip-failed");
  const undo = form.get("undo") === "1";
  const done = await setSkip(org.id, String(form.get("calendar") ?? ""), String(form.get("event") ?? ""), scope, !undo, (await headers()).get("cookie"));
  revalidatePath("/app/calendar");
  redirect(`/app/calendar?calendar=${"error" in done ? "skip-failed" : undo ? "unskipped" : "skipped"}`);
}

/** Marks a meeting a sales call (it gets a report and a bot) or not, asks for a bot alone, or goes back to Prepwon's guess. */
export async function markSalesCall(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const value = String(form.get("sales") ?? "");
  const bot = value === "bot";
  const sales = value === "yes" ? true : value === "no" || bot ? false : null;
  const done = await setSales(org.id, String(form.get("calendar") ?? ""), String(form.get("event") ?? ""), { sales, ...(bot && { bot }) }, (await headers()).get("cookie"));
  revalidatePath("/app/calendar");
  revalidatePath("/app");
  revalidatePath("/app/calls");
  redirect(`/app/calendar?calendar=${"error" in done ? "skip-failed" : bot ? "bot-only" : sales === false ? "not-sales" : "sales"}`);
}
