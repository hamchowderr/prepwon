"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { rerunReview } from "@/lib/server/practice";
import { requireOrg } from "@/lib/server/session";

/** Writes a practice call's failed review again; the page shows it being written. */
export async function runReviewAgain(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const under = encodeURIComponent(String(form.get("under") ?? ""));
  const practiceId = String(form.get("practiceId") ?? "");
  const ok = await rerunReview(org.id, practiceId, (await headers()).get("cookie"));
  redirect(`/app/practice/${under}/${encodeURIComponent(practiceId)}${ok ? "" : "?rerun=failed"}`);
}
