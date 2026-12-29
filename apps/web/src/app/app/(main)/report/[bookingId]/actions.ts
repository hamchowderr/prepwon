"use server";

import { type ConfirmFields, type OutcomeErrors, type OutcomeFields, parseConfirmed, parseOutcome, parseResults, type ResultFields } from "@prepwon/domain";
import { confirmStore, resultsStore } from "@prepwon/db";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { rerunCallReview } from "@/lib/server/call-notes";
import { moveRecording, rerunReport, sendCallWords } from "@/lib/server/calls";
import { saveOutcome } from "@/lib/server/deals";
import { chooseVersion } from "@/lib/server/report-versions";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export type OutcomeState = { errors: OutcomeErrors; fields: OutcomeFields; saved: boolean };

/** Records how a call went, for a booking in the signed-in user's organisation. */
export async function recordOutcome(prev: OutcomeState, form: FormData): Promise<OutcomeState> {
  const { user, org } = await requireOrg();
  const bookingId = String(form.get("bookingId") ?? "");
  const fields: OutcomeFields = {
    stage: String(form.get("stage") ?? ""),
    reason: String(form.get("reason") ?? ""),
    nextStep: String(form.get("nextStep") ?? ""),
    nextAt: String(form.get("nextAt") ?? ""),
    value: String(form.get("value") ?? ""),
    monthly: String(form.get("monthly") ?? ""),
  };
  const parsed = parseOutcome(fields);
  if (!parsed.ok) return { errors: parsed.errors, fields, saved: false };
  const { control } = await services();
  const saved = await saveOutcome(await control.openOrgDb(org.id), bookingId, parsed.outcome, user.id);
  if (!saved) return { ...prev, errors: { stage: "This call is no longer here." }, fields, saved: false };
  revalidatePath(`/app/report/${bookingId}`);
  revalidatePath("/app/deals");
  return { errors: {}, fields, saved: true };
}

/** Saves a won client's numbers and their permission to share the result. `today` is the rep's own day. Returns why not, or null. */
export async function saveResults(bookingId: string, fields: ResultFields, today: string): Promise<string | null> {
  const { org } = await requireOrg();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return "That was not saved. Try again in a moment.";
  const { control } = await services();
  const store = resultsStore(await control.openOrgDb(org.id));
  const parsed = parseResults(fields, today, (await store.read(String(bookingId))).agreedOn);
  if (!parsed.ok) return parsed.error;
  const error = await store.save(String(bookingId), parsed.results);
  if (!error) revalidatePath(`/app/report/${bookingId}`);
  return error;
}

/** Saves what the rep confirmed by phone before the call. Returns why not, or null. */
export async function saveConfirmed(bookingId: string, fields: ConfirmFields): Promise<string | null> {
  const { user, org } = await requireOrg();
  const parsed = parseConfirmed(fields);
  if (!parsed.ok) return parsed.error;
  const { control } = await services();
  if (!(await confirmStore(await control.openOrgDb(org.id)).save(String(bookingId), parsed.confirmed, user.id))) return "This call is no longer here.";
  revalidatePath(`/app/report/${bookingId}`);
  return null;
}

/** Writes the call's notes and its page from what the rep typed. */
export async function writeFromNotes(_: { error: string | null; text: string }, form: FormData): Promise<{ error: string | null; text: string }> {
  const { org } = await requireOrg();
  const bookingId = String(form.get("bookingId") ?? "");
  const text = String(form.get("text") ?? "").trim();
  if (!text) return { error: "Write what was said on the call first.", text };
  const done = await sendCallWords(org.id, bookingId, { text }, (await headers()).get("cookie"));
  if ("error" in done) return { error: done.error, text };
  revalidatePath(`/app/report/${bookingId}`);
  return { error: null, text };
}

/** Writes the call's notes, its review and its page from a transcript, with the rep's side marked. */
export async function writeFromTranscript(_: { error: string | null }, form: FormData): Promise<{ error: string | null }> {
  const { org } = await requireOrg();
  const bookingId = String(form.get("bookingId") ?? "");
  const reps = form.getAll("rep").map(String);
  if (!reps.length) return { error: "Pick which speaker is you." };
  const done = await sendCallWords(org.id, bookingId, { transcript: String(form.get("transcript") ?? ""), reps }, (await headers()).get("cookie"));
  if ("error" in done) return { error: done.error };
  revalidatePath(`/app/report/${bookingId}`);
  return { error: null };
}

/** Moves a computer recording to the call it was of. The page is left as it is, so the rep can read what could not follow. */
export async function moveCallRecording(from: string, to: string): Promise<{ left: string[] } | { error: string }> {
  const { org } = await requireOrg();
  return moveRecording(org.id, String(from), String(to), (await headers()).get("cookie"));
}

/** Runs a booking's report again, for a report with gaps; the page shows Researching until it is done. */
export async function runReportAgain(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const bookingId = String(form.get("bookingId") ?? "");
  const done = await rerunReport(org.id, bookingId, (await headers()).get("cookie"));
  revalidatePath(`/app/report/${bookingId}`);
  redirect(`/app/report/${encodeURIComponent(bookingId)}${"error" in done ? `?rerun=failed` : ""}`);
}

/** Makes an earlier run of the report the one this call uses. False when it could not be. */
export async function pickReportVersion(bookingId: string, versionId: string): Promise<boolean> {
  const { org } = await requireOrg();
  const { control } = await services();
  const done = await chooseVersion(await control.openOrgDb(org.id), String(bookingId), String(versionId));
  revalidatePath("/app", "layout");
  return done;
}

/** Writes a real call's failed review again; the page shows it being written. */
export async function runCallReviewAgain(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const bookingId = String(form.get("bookingId") ?? "");
  const ok = await rerunCallReview(org.id, bookingId, (await headers()).get("cookie"));
  revalidatePath(`/app/report/${bookingId}`);
  redirect(`/app/report/${encodeURIComponent(bookingId)}${ok ? "" : "?rerun=review"}`);
}

export type WebsiteState = { error: string | null; website: string };

/** Gives a booking the business's website and makes its report from it. A bad address changes nothing. */
export async function researchWebsite(_prev: WebsiteState, form: FormData): Promise<WebsiteState> {
  const { org } = await requireOrg();
  const bookingId = String(form.get("bookingId") ?? "");
  const website = String(form.get("website") ?? "").trim();
  const done = await rerunReport(org.id, bookingId, (await headers()).get("cookie"), process.env, fetch, website);
  if ("error" in done) return { error: done.error, website };
  revalidatePath(`/app/report/${bookingId}`);
  redirect(`/app/report/${encodeURIComponent(bookingId)}`);
}
