"use client";

import { useState } from "react";
import { EmailFields } from "@/components/app/follow-up-email";
import { primaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import type { LaterEmail } from "@/lib/server/deals";
import { cn } from "@/lib/utils";

/** An email drafted some time after the call. The rep changes it here and sends it from their own mail. */
export function LaterEmailCard({ draft }: { draft: LaterEmail }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState({ subject: draft.subject, body: draft.body });
  return (
    <div className="mx-4 mb-4 flex flex-col items-start gap-2 rounded-pw-8 bg-pw-hl p-3 sm:mx-5">
      <p className="m-0 text-sm text-pw-ink">
        <span className="font-bold">This deal has gone quiet.</span> A new email from your call is ready.
      </p>
      <button type="button" onClick={() => setOpen(true)} className={cn(primaryAction, "min-h-11")}>
        Read The New Email
      </button>
      <SidePanel title="New Email" open={open} onOpenChange={setOpen}>
        <div className="flex flex-col gap-4">
          <p className="m-0 text-sm text-pw-ink2">{draft.to ? `To ${draft.to}` : "This booking has no email address, so you add it in your own email."}</p>
          <EmailFields to={draft.to} email={email} onChange={setEmail} />
        </div>
      </SidePanel>
    </div>
  );
}
