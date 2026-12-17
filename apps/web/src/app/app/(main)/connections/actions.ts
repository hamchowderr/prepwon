"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { BOOKING_FIELD_LABELS } from "@prepwon/domain";
import { apiBase } from "@/lib/server/api";
import { hookFromForm, saveHook, webhookAddress } from "@/lib/server/booking-hook";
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
  redirect("/app/connections");
}

export type BookingAddressState = { address: string | null; error: string | null };

/**
 * Makes a new webhook address for the company's booking tool, replacing any
 * earlier one (which stops working). Returned once to the owner who made it.
 */
export async function makeBookingAddress(_prev: BookingAddressState, _form: FormData): Promise<BookingAddressState> {
  const { org } = await requireOrg();
  if (org.role !== "owner") return { address: null, error: "Only an owner of your company can make the webhook address." };
  if (!apiBase()) return { address: null, error: "Booking webhooks are not set up on this server yet." };
  const { control } = await services();
  const secret = await control.setBookingsSecret(org.id);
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
