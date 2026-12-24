"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { type AdminResult, approveSignup, declineSignup, letInNext } from "@/lib/server/beta-admin";
import { researchCompany } from "@/lib/server/company";
import { services } from "@/lib/server/services";
import { requireUser } from "@/lib/server/session";

export type WaitlistState = { result: AdminResult | null };

/** One action for the waitlist page; `intent` is approve, add (add and approve), decline or next (the next 10 in line). */
export async function waitlistAction(_prev: WaitlistState, form: FormData): Promise<WaitlistState> {
  const user = await requireUser();
  const { beta, sendMail, config } = await services();
  const cookie = (await headers()).get("cookie");
  const deps = { beta, sendMail, baseURL: config.baseURL, adminEmails: config.adminEmails, research: (website: string) => researchCompany(website, cookie) };
  const email = String(form.get("email") ?? "");
  const intent = String(form.get("intent") ?? "");
  const result =
    intent === "next"
      ? await letInNext(deps, user.email)
      : intent === "decline"
      ? await declineSignup(deps, user.email, email)
      : intent === "approve" || intent === "add"
        ? await approveSignup(deps, user.email, email, intent === "add")
        : ({ ok: false, error: "Unknown change." } as const);
  if (result.ok) revalidatePath("/app/admin/beta");
  return { result };
}
