"use client";

import { useState } from "react";
import { WrongCall } from "@/app/app/(main)/report/[bookingId]/wrong-call";
import type { AppCall } from "@/lib/server/calls";
import { CardActions } from "./card-actions";
import { ProposeTimes } from "./propose-times";
import { SidePanel } from "./side-panel";

/** What the rep can do with a call's notes. `children` are all of the notes, when they say more than the card. */
export function CallNotesActions({ prospect, wrong, children }: { prospect: { name: string; email: string | null } | null; wrong: { from: string; calls: AppCall[] } | null; children?: React.ReactNode }) {
  const [open, setOpen] = useState<"times" | "notes" | "wrong" | null>(null);
  const panel = (name: NonNullable<typeof open>) => ({ open: open === name, onOpenChange: (on: boolean) => setOpen(on ? name : null) });
  return (
    <>
      <CardActions
        card="Call Notes"
        actions={[
          ...(prospect ? [{ label: "Propose Two Times", onSelect: () => setOpen("times") }] : []),
          ...(children ? [{ label: "Read All Notes", onSelect: () => setOpen("notes") }] : []),
          ...(wrong ? [{ label: "Wrong Call?", onSelect: () => setOpen("wrong") }] : []),
        ]}
      />
      {prospect && <ProposeTimes {...prospect} {...panel("times")} />}
      {children && (
        <SidePanel title="Call Notes" {...panel("notes")}>
          {children}
        </SidePanel>
      )}
      {wrong && <WrongCall {...wrong} {...panel("wrong")} />}
    </>
  );
}
