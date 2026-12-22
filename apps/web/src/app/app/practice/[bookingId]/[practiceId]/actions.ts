"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { rerunReview } from "@/lib/server/practice";
import { requireOrg } from "@/lib/server/session";

/** Writes a practice call's failed review again; the page shows it being written. */
export async function runReviewAgain(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const bookingId = encodeURIComponent(String(form.get("bookingId") ?? ""));
  const practiceId = String(form.get("practiceId") ?? "");
  const ok = await rerunReview(org.id, practiceId, (await headers()).get("cookie"));
  redirect(`/app/practice/${bookingId}/${encodeURIComponent(practiceId)}${ok ? "" : "?rerun=failed"}`);
}
