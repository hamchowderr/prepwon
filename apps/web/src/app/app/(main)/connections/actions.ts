"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hookForTool } from "@/lib/booking-setup";
import { providerSection } from "@/lib/connection-sections";
import { BOOKING_FIELD_LABELS } from "@prepwon/domain";
import { apiBase } from "@/lib/server/api";
import { hookFromForm, loadHook, saveHook, webhookAddress } from "@/lib/server/booking-hook";
import { type ChatStep, isChatPlatform, removeChatChannel, startChatConnect } from "@/lib/server/notice-channels";
import { composioFromEnv, connectLink, disconnect, isProvider } from "@/lib/server/connections";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

/** Sends the person to the tool's sign-in through a Composio Connect Link for their organisation. */
export async function connectTool(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  if (org.role !== "owner") redirect("/app/connections?error=owner");
  const provider = String(form.get("provider") ?? "");
  if (!isProvider(provider)) redirect("/app/connections?error=unknown");
  const { config } = await services();
  let url: string;
  try {
    url = await connectLink(composioFromEnv(), org.id, provider, `${config.baseURL}/app/connections?back=${provider}`);
  } catch (error) {
    console.error(`[connections] Connect link for ${provider} failed`, error);
    redirect(`/app/connections?error=${provider}`);
  }
  redirect(url);
}

export async function disconnectTool(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  if (org.role !== "owner") redirect("/app/connections?error=owner");
  const provider = String(form.get("provider") ?? "");
  if (!isProvider(provider)) redirect("/app/connections?error=unknown");
  try {
    await disconnect(composioFromEnv(), org.id, provider);
  } catch (error) {
    console.error(`[connections] Disconnect ${provider} failed`, error);
    redirect(`/app/connections?error=${provider}`);
  }
  redirect(`/app/connections?section=${providerSection(provider)}`);
}

export type BookingAddressState = { address: string | null; error: string | null };

/**
 * Makes a new webhook address for the company's booking tool, replacing any
 * earlier one (which stops working), and saves that tool so its bookings are
 * read the right way. Returned once to the owner who made it.
 */
export async function makeBookingAddress(_prev: BookingAddressState, form: FormData): Promise<BookingAddressState> {
  const { org } = await requireOrg();
  if (org.role !== "owner") return { address: null, error: "Only an owner of your company can make the webhook address." };
  if (!apiBase()) return { address: null, error: "Booking webhooks are not set up on this server yet." };
  const picked = hookFromForm(form);
  if ("error" in picked) return { address: null, error: picked.error };
  const cookie = (await headers()).get("cookie");
  const hook = await loadHook(org.id, cookie);
  if ("error" in hook) return { address: null, error: hook.error };
  const saved = await saveHook(org.id, cookie, hookForTool(picked.tool, hook.view));
  if ("error" in saved) return { address: null, error: saved.error };
  const { control } = await services();
  const secret = await control.setBookingsSecret(org.id);
  revalidatePath("/app/connections");
  return { address: webhookAddress(org.id, secret), error: null };
}

export type BookingHookState = { ok: boolean | null; message: string | null };

/** Saves which booking tool the company uses and how its delivery maps onto a booking. */
export async function saveBookingHook(_prev: BookingHookState, form: FormData): Promise<BookingHookState> {
  const { org } = await requireOrg();
  if (org.role !== "owner") return { ok: false, message: "Only an owner of your company can change the booking webhook." };
  const hook = hookFromForm(form);
  if ("error" in hook) return { ok: false, message: hook.error };
  const saved = await saveHook(org.id, (await headers()).get("cookie"), hook);
  if ("error" in saved) return { ok: false, message: saved.error };
  revalidatePath("/app/connections");
  const newest = saved.view.deliveries[0];
  if (newest?.status === "incomplete") return { ok: true, message: `Saved. The test booking still misses: ${newest.missing.map((f) => BOOKING_FIELD_LABELS[f]).join(", ")}.` };
  if (newest?.status === "booked" || newest?.status === "repeated")
    return { ok: true, message: "Saved. The test booking is now a booking, and new bookings will be read the same way." };
  return { ok: true, message: newest ? "Saved." : "Saved. Send a test booking from your tool to check it." };
}

export type ChatConnectState = { step: ChatStep | null; error: string | null };

/** Starts linking a chat app: Slack goes to its sign-in, Teams and Telegram show a code to send the bot. */
export async function connectChat(_prev: ChatConnectState, form: FormData): Promise<ChatConnectState> {
  const { org } = await requireOrg();
  const platform = String(form.get("platform") ?? "");
  if (!isChatPlatform(platform)) return { step: null, error: "Unknown chat app." };
  const step = await startChatConnect(org.id, platform, (await headers()).get("cookie"));
  if ("error" in step) return { step: null, error: step.error };
  if (step.kind === "redirect") redirect(step.url);
  return { step, error: null };
}

/** Stops the rep's notices in one chat app. */
export async function disconnectChat(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const platform = String(form.get("platform") ?? "");
  if (!isChatPlatform(platform)) redirect("/app/connections?chat=failed");
  const done = await removeChatChannel(org.id, platform, (await headers()).get("cookie"));
  revalidatePath("/app/connections");
  redirect(`/app/connections?chat=${"error" in done ? "failed" : "removed"}`);
}
