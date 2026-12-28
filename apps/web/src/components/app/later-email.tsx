"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { EmailFields } from "@/components/app/follow-up-email";
import { SidePanel } from "@/components/app/side-panel";
import type { LaterEmail } from "@/lib/server/deals";

/** An email drafted some time after the call. The rep changes it here and sends it from their own mail. */
export function LaterEmailCard({ draft }: { draft: LaterEmail }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState({ subject: draft.subject, body: draft.body });
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mx-4 mb-3 flex cursor-pointer flex-col rounded-pw-8 border-0 bg-pw-hl px-3 py-2 text-left text-sm text-pw-ink hover:opacity-90 sm:mx-5">
        <span className="font-bold">{draft.offer ? `Next Offer: ${draft.offer}` : "This Deal Has Gone Quiet"}</span>
        <span className="flex items-center gap-1 font-semibold text-pw-accent">
          Read The New Email <ChevronRight aria-hidden="true" className="size-4" />
        </span>
      </button>
      <SidePanel title="New Email" open={open} onOpenChange={setOpen}>
        <div className="flex flex-col gap-4">
          <p className="m-0 text-sm text-pw-ink2">{draft.to ? `To ${draft.to}` : "This booking has no email address, so you add it in your own email."}</p>
          <EmailFields to={draft.to} email={email} onChange={setEmail} />
        </div>
      </SidePanel>
    </>
  );
}
