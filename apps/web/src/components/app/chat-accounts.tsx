"use client";

import { useActionState } from "react";
import { type ChatConnectState, connectChat, disconnectChat } from "@/app/app/(main)/connections/actions";
import { Chip, Logo, primaryAction, secondaryAction } from "@/components/app/parts";
import { TOOLS, type Tool } from "@/lib/integrations";
import type { ChatPlatform, ChatView } from "@/lib/server/notice-channels";

const ROWS: { platform: ChatPlatform; tool: Tool; does: string; send: string }[] = [
  { platform: "slack", tool: TOOLS.slack, does: "Your notices in a Slack message from the Prepwon app.", send: "" },
  {
    platform: "teams",
    tool: TOOLS.teams,
    does: "Your notices in a Teams chat with the Prepwon app.",
    send: "Add the Prepwon app in Teams, then send it this code:",
  },
  {
    platform: "telegram",
    tool: TOOLS.telegram,
    does: "Your notices in a Telegram chat with the Prepwon bot.",
    send: "Open the Prepwon bot in Telegram and press Start. If it asks, send it this code:",
  },
];

const OPEN: Record<ChatPlatform, string> = { slack: "Open Slack", teams: "Open Teams", telegram: "Open Telegram" };

function ChatRow({ platform, tool, does, send, view }: (typeof ROWS)[number] & { view: ChatView | null }) {
  const [state, action, pending] = useActionState<ChatConnectState, FormData>(connectChat, { step: null, error: null });
  const linked = view?.channels.find((c) => c.platform === platform) ?? null;
  const available = view?.platforms.includes(platform) ?? false;
  const step = state.step?.kind === "code" ? state.step : null;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-pw-line px-5 py-4 first:border-t-0">
      <Logo src={tool.logo} alt="" />
      <div className="min-w-[12rem] flex-1 leading-snug">
        <p className="m-0 flex flex-wrap items-center gap-2">
          <span className="font-bold text-pw-ink">{tool.name}</span>
          {linked ? <Chip tone="good">Connected</Chip> : <Chip>Not connected</Chip>}
        </p>
        <p className="m-0 text-sm text-pw-ink2">{does}</p>
        {linked?.label && <p className="m-0 text-xs text-pw-ink3">{linked.label}</p>}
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
        {available ? (
          <form action={action}>
            <input type="hidden" name="platform" value={platform} />
            <button type="submit" className={linked ? secondaryAction : primaryAction} disabled={pending}>
              {linked ? "Connect Again" : `Connect ${tool.name}`}
            </button>
          </form>
        ) : (
          !linked && (
            <button type="button" disabled className={secondaryAction}>
              Coming Next
            </button>
          )
        )}
      </div>
      {step && (
        <div className="flex basis-full flex-wrap items-center gap-3 rounded-[10px] bg-pw-panel px-4 py-3" role="status">
          <p className="m-0 basis-full text-sm text-pw-ink2">{send}</p>
          <code className="rounded-[6px] bg-pw-surface px-3 py-1.5 font-mono text-lg font-bold tracking-[0.2em] text-pw-ink">{step.code}</code>
          <a href={step.url} target="_blank" rel="noopener noreferrer" className={secondaryAction}>
            {OPEN[platform]}
          </a>
          <p className="m-0 basis-full text-xs text-pw-ink3">The code works once, for 30 minutes. Reload this page after you send it.</p>
        </div>
      )}
    </li>
  );
}

/**
 * Each rep's own chat apps for notices (the notetaker joined, notes are ready,
 * a calendar disconnected). The app keeps every notice; a chat app gets a copy.
 */
export function ChatAccounts({ view }: { view: ChatView | null }) {
  return (
    <ul className="m-0 list-none p-0" aria-label="Your Chat Apps">
      {ROWS.map((r) => (
        <ChatRow key={r.platform} {...r} view={view} />
      ))}
    </ul>
  );
}
