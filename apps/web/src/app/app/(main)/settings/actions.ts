"use server";

import { revalidatePath } from "next/cache";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { changeRole, inviteTeammate, removeMember, revokeInvite, type TeamResult } from "@/lib/server/team";

export type TeamState = { result: TeamResult | null };

/** One action for the Team panel; `intent` says which change. Owners only. */
export async function teamAction(_prev: TeamState, form: FormData): Promise<TeamState> {
  const { user, org } = await requireOrg();
  const { control, sendMail, config } = await services();
  const get = (k: string) => String(form.get(k) ?? "");
  let result: TeamResult;
  switch (get("intent")) {
    case "invite":
      result = await inviteTeammate({ control, sendMail, baseURL: config.baseURL }, org, user, get("email"), get("role"));
      break;
    case "revoke":
      result = await revokeInvite(control, org, get("inviteId"));
      break;
    case "role":
      result = await changeRole(control, org, get("userId"), get("role"));
      break;
    case "remove":
      result = await removeMember(control, org, get("userId"));
      break;
    default:
      result = { ok: false, error: "Unknown change." };
  }
  if (result.ok) revalidatePath("/app/settings");
  return { result };
}
