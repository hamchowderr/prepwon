"use server";

import { answerStore } from "@prepwon/db";
import { PUSHBACK_KINDS } from "@prepwon/domain";
import { revalidatePath } from "next/cache";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

/** Makes a reply from one of the org's own calls its answer to that kind of pushback. */
export async function saveAnswer(form: FormData): Promise<void> {
  const { user, org } = await requireOrg();
  const { control } = await services();
  await answerStore(await control.openOrgDb(org.id)).save(String(form.get("callId") ?? ""), Number(form.get("line") ?? -1), user.id);
  revalidatePath("/app/deals/answers");
}

/** Puts the standard question back for a kind. */
export async function clearAnswer(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const kind = PUSHBACK_KINDS.find((k) => k === form.get("kind"));
  if (!kind) return;
  const { control } = await services();
  await answerStore(await control.openOrgDb(org.id)).clear(kind);
  revalidatePath("/app/deals/answers");
}
