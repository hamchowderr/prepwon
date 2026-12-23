"use client";

import type { Line } from "@prepwon/domain";
import { createContext, useContext, useState } from "react";
import { CallConversation } from "./call-conversation";
import type { SoundState } from "./call-player";
import { SidePanel } from "./side-panel";

const OpenAt = createContext<(line: number | null) => void>(() => {});

/** Keeps everything said on a call one press away: any `ReadTheCall` inside opens it beside the page. */
export function CallBeside({ lines, sound, children }: { lines: Line[]; sound: { address: string; state: SoundState } | null; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [line, setLine] = useState<number | null>(null);
  return (
    <OpenAt
      value={(at) => {
        setLine(at);
        setOpen(true);
      }}
    >
      {children}
      <SidePanel title="The Full Conversation" open={open} onOpenChange={setOpen}>
        <CallConversation lines={lines} sound={sound} marked={line} />
      </SidePanel>
    </OpenAt>
  );
}

/** Opens the conversation, at `line` when there is one. */
export function ReadTheCall({ line = null, className, children }: { line?: number | null; className?: string; children: React.ReactNode }) {
  const openAt = useContext(OpenAt);
  return (
    <button type="button" onClick={() => openAt(line)} className={className}>
      {children}
    </button>
  );
}
