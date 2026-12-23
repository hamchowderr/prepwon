"use server";

import { redirect } from "next/navigation";
import { services } from "@/lib/server/services";
import { requireUser } from "@/lib/server/session";
import { type SetupErrors, setupOrg } from "@/lib/server/setup";

export type SetupState = { errors: SetupErrors; name: string; website: string };

/** Creates the signed-in user's organisation, then shows what their website says they sell. */
export async function createOrganisation(_prev: SetupState, form: FormData): Promise<SetupState> {
  const user = await requireUser();
  const fields = { name: String(form.get("name") ?? ""), website: String(form.get("website") ?? "") };
  const { control } = await services();
  const result = await setupOrg(control, user.id, fields);
  if (!result.ok) return { errors: result.errors, ...fields };
  redirect("/app/setup/services");
}
