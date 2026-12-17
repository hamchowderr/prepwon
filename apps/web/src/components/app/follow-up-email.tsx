"use client";

import { useId, useState } from "react";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import type { FollowUp } from "@/lib/follow-up";
import { cn } from "@/lib/utils";

const field =
  "w-full rounded-[8px] border border-pw-ink3 bg-pw-surface px-3.5 py-2.5 text-left text-base text-pw-ink outline-none focus-visible:border-pw-accent";

/** A mailto link: opens the draft in the rep's own mail app. Prepwon sends nothing. */
export function mailtoHref(to: string | null, subject: string, body: string): string {
  return `mailto:${to ? encodeURIComponent(to) : ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** The follow-up email draft: written from the call, the outcome and the live page; the rep copies it or opens it in their mail app. */
export function FollowUpEmail({ followUp, busy, onWrite }: { followUp: FollowUp; busy: boolean; onWrite: () => Promise<unknown> }) {
  const id = useId();
  const written = followUp.email;
  const [subject, setSubject] = useState(written?.subject ?? "");
  const [body, setBody] = useState(written?.body ?? "");
  const [seen, setSeen] = useState(written?.writtenAt ?? null);
  const [copied, setCopied] = useState(false);
  // A new draft from the server replaces what is in the boxes.
  if (written && written.writtenAt !== seen) {
    setSeen(written.writtenAt);
    setSubject(written.subject);
    setBody(written.body);
    setCopied(false);
  }

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-[10px] border border-pw-line p-3">
      <h3 id={`${id}-title`} className="m-0 text-sm font-bold text-pw-ink">
        Follow-Up Email
      </h3>
      {!written ? (
        <>
          <p className="m-0 text-sm text-pw-ink2">A short email with the page link, written from the call and your outcome. You send it from your own email.</p>
          <button type="button" onClick={onWrite} disabled={busy} className={cn(primaryAction, "min-h-11 self-start")}>
            {busy ? "Writing…" : "Write The Email"}
          </button>
        </>
      ) : (
        <>
          {written.to && <p className="m-0 text-sm text-pw-ink2">To {written.to}</p>}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-subject`} className="text-sm font-bold text-pw-ink">
              Subject
            </label>
            <input id={`${id}-subject`} value={subject} onChange={(e) => setSubject(e.target.value)} className={cn(field, "min-h-11")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-body`} className="text-sm font-bold text-pw-ink">
              Email
            </label>
            <textarea id={`${id}-body`} rows={10} value={body} onChange={(e) => setBody(e.target.value)} className={cn(field, "resize-y")} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className={secondaryAction}
              onClick={async () => {
                await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
                setCopied(true);
              }}
            >
              {copied ? "Email Copied" : "Copy Email"}
            </button>
            <a href={mailtoHref(written.to, subject, body)} className={primaryAction}>
              Open In Email
            </a>
          </div>
          <button type="button" onClick={onWrite} disabled={busy} className={cn(secondaryAction, "self-start")}>
            {busy ? "Writing…" : "Write It Again"}
          </button>
        </>
      )}
    </section>
  );
}
