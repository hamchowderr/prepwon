"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { type ChatConnectState, connectChat, disconnectChat } from "@/app/app/(main)/connections/actions";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { CHAT_TOOLS } from "@/lib/connection-directory";
import type { ChatPlatform, ChatView } from "@/lib/server/notice-channels";

const TEXT: Record<ChatPlatform, { does: string; send: string; open: string }> = {
  slack: { does: "Sends your notices to you in Slack: a bot joined, notes are ready, a calendar needs attention.", send: "", open: "Open Slack" },
  teams: {
    does: "Sends your notices to you in Teams: a bot joined, notes are ready, a calendar needs attention.",
    send: "Add the Prepwon app in Teams, then send it this code:",
    open: "Open Teams",
  },
  telegram: {
    does: "Sends your notices to you in Telegram: a bot joined, notes are ready, a calendar needs attention.",
    send: "Open the Prepwon bot in Telegram and press Start. If it asks, send it this code:",
    open: "Open Telegram",
  },
  discord: { does: "Sends your notices to you in Discord as direct messages: a bot joined, notes are ready, a calendar needs attention.", send: "", open: "Open Discord" },
};

/** One chat app the signed-in person gets their notices in. The app keeps every notice; the chat app gets a copy. */
export function ChatAccount({ platform, view }: { platform: ChatPlatform; view: ChatView }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<ChatConnectState, FormData>(connectChat, { step: null, error: null });
  const linked = view.channels.find((c) => c.platform === platform) ?? null;
  const { name } = CHAT_TOOLS[platform];
  const { does, send, open } = TEXT[platform];
  const step = state.step?.kind === "code" && !linked ? state.step : null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
      <div className="min-w-[12rem] flex-1 leading-snug">
        <p className="m-0 text-sm text-pw-ink2">{does}</p>
        {linked?.label && <p className="m-0 mt-1 text-sm font-semibold text-pw-ink">{linked.label}</p>}
        {state.error && (
          <p role="alert" className="m-0 mt-2 text-sm font-semibold text-pw-warn">
            {state.error}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {linked && (
          <form action={disconnectChat}>
            <input type="hidden" name="platform" value={platform} />
            <button type="submit" className={secondaryAction}>
              Disconnect
            </button>
          </form>
        )}
        {view.platforms.includes(platform) && (
          <form action={action}>
            <input type="hidden" name="platform" value={platform} />
            <button type="submit" className={linked || step ? secondaryAction : primaryAction} disabled={pending}>
              {linked ? "Connect Again" : step ? "Get A New Code" : `Connect ${name}`}
            </button>
          </form>
        )}
      </div>
      {step && (
        <div className="flex basis-full flex-wrap items-center gap-3 rounded-pw-10 bg-pw-panel px-4 py-3" role="status">
          <p className="m-0 basis-full text-sm text-pw-ink2">{send}</p>
          <code className="rounded-pw-6 bg-pw-surface px-3 py-1.5 font-mono text-lg font-bold tracking-[0.2em] text-pw-ink">{step.code}</code>
          <a href={step.url} target="_blank" rel="noopener noreferrer" className={primaryAction}>
            {open}
          </a>
          <button type="button" className={secondaryAction} onClick={() => router.refresh()}>
            Check Again
          </button>
          <p className="m-0 basis-full text-xs text-pw-ink3">The code works once, for 30 minutes.</p>
        </div>
      )}
    </div>
  );
}
