"use server";

import { redirect } from "next/navigation";
import { composioFromEnv, connectLink, disconnect, isCrmProvider } from "@/lib/server/connections";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

/** Sends the person to the CRM's sign-in through a Composio Connect Link for their organisation. */
export async function connectCrm(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const provider = String(form.get("provider") ?? "");
  if (!isCrmProvider(provider)) redirect("/app/connections?error=unknown");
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

export async function disconnectCrm(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const provider = String(form.get("provider") ?? "");
  if (!isCrmProvider(provider)) redirect("/app/connections?error=unknown");
  try {
    await disconnect(composioFromEnv(), org.id, provider);
  } catch (error) {
    console.error(`[connections] Disconnect ${provider} failed`, error);
    redirect(`/app/connections?error=${provider}`);
  }
  redirect("/app/connections");
}
