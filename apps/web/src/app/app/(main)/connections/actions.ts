"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { type ChatStep, isChatPlatform, removeChatChannel, startChatConnect } from "@/lib/server/notice-channels";
import { subAccountStore } from "@prepwon/db";
import { checkHighLevel, composioFromEnv, connectLink, crmStates, disconnect, isProvider } from "@/lib/server/connections";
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
  redirect(`/app/connections?open=${provider}`);
}

/** Saves which GoHighLevel sub-account Prepwon works on. Only one the connection can reach is taken. */
export async function pickSubAccount(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  if (org.role !== "owner") redirect("/app/connections?error=owner");
  const picked = String(form.get("subAccount") ?? "");
  const setup = composioFromEnv();
  const store = subAccountStore(await (await services()).control.openOrgDb(org.id));
  const states = await checkHighLevel(setup, org.id, (await crmStates(setup, org.id)).states, store.get);
  const state = states.find((s) => s.provider === "gohighlevel");
  if (!state || !("accountId" in state) || !state.choices?.some((c) => c.id === picked)) redirect("/app/connections?error=gohighlevel");
  await store.set(state.accountId, picked);
  redirect("/app/connections?back=gohighlevel");
}

export type ChatConnectState = { step: ChatStep | null; error: string | null };

/** Starts linking a chat app: Slack goes to its sign-in, Teams and Telegram show a code to send the bot. */
export async function connectChat(_prev: ChatConnectState, form: FormData): Promise<ChatConnectState> {
  const { org } = await requireOrg();
  const platform = String(form.get("platform") ?? "");
  if (!isChatPlatform(platform)) return { step: null, error: "Unknown chat app." };
  const step = await startChatConnect(org.id, platform, (await headers()).get("cookie"));
  if ("error" in step) return { step: null, error: step.error };
  if (step.kind === "redirect") redirect(step.url);
  return { step, error: null };
}

/** Stops the rep's notices in one chat app. */
export async function disconnectChat(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  const platform = String(form.get("platform") ?? "");
  if (!isChatPlatform(platform)) redirect("/app/connections?chat=failed");
  const done = await removeChatChannel(org.id, platform, (await headers()).get("cookie"));
  revalidatePath("/app/connections");
  redirect(`/app/connections?open=${platform}&chat=${"error" in done ? "failed" : "removed"}`);
}
