"use server";

import { revalidatePath } from "next/cache";
import { type AdminResult, approveSignup, declineSignup } from "@/lib/server/beta-admin";
import { services } from "@/lib/server/services";
import { requireUser } from "@/lib/server/session";

export type WaitlistState = { result: AdminResult | null };

/** One action for the waitlist page; `intent` is approve, add (add and approve) or decline. */
export async function waitlistAction(_prev: WaitlistState, form: FormData): Promise<WaitlistState> {
  const user = await requireUser();
  const { beta, sendMail, config } = await services();
  const deps = { beta, sendMail, baseURL: config.baseURL, adminEmails: config.adminEmails };
  const email = String(form.get("email") ?? "");
  const intent = String(form.get("intent") ?? "");
  const result =
    intent === "decline"
      ? await declineSignup(deps, user.email, email)
      : intent === "approve" || intent === "add"
        ? await approveSignup(deps, user.email, email, intent === "add")
        : ({ ok: false, error: "Unknown change." } as const);
  if (result.ok) revalidatePath("/app/admin/beta");
  return { result };
}
