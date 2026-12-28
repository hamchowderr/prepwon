"use client";

import { useId, useState } from "react";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { cn } from "@/lib/utils";

export const field =
  "w-full rounded-pw-8 border border-pw-ink3 bg-pw-surface px-3.5 py-2.5 text-left text-base text-pw-ink outline-none focus-visible:border-pw-accent";

/** A mailto link: opens the draft in the rep's own mail app. Prepwon sends nothing. */
export function mailtoHref(to: string | null, subject: string, body: string): string {
  return `mailto:${to ? encodeURIComponent(to) : ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export type Email = { subject: string; body: string };

/** A drafted email the rep changes here, then copies or opens in their own mail app. */
export function EmailFields({ to, email, live = true, onChange }: { to: string | null; email: Email; live?: boolean; onChange: (email: Email) => void }) {
  const id = useId();
  const [copied, setCopied] = useState(false);
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-subject`} className="text-sm font-bold text-pw-ink">
          Subject
        </label>
        <input id={`${id}-subject`} value={email.subject} maxLength={120} onChange={(e) => onChange({ ...email, subject: e.target.value })} className={cn(field, "min-h-11")} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-body`} className="text-sm font-bold text-pw-ink">
          Email
        </label>
        <textarea id={`${id}-body`} rows={6} value={email.body} maxLength={4000} onChange={(e) => onChange({ ...email, body: e.target.value })} className={cn(field, "field-sizing-content resize-none")} />
      </div>
      {live && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={secondaryAction}
            onClick={async () => {
              await navigator.clipboard.writeText(`Subject: ${email.subject}\n\n${email.body}`);
              setCopied(true);
            }}
          >
            {copied ? "Email Copied" : "Copy Email"}
          </button>
          <a href={mailtoHref(to, email.subject, email.body)} className={primaryAction}>
            Open In Email
          </a>
        </div>
      )}
    </>
  );
}

/** The email that goes with the page, in the rep's hands: they change it here and send it from their own mail. */
export function FollowUpEmail({
  to,
  email,
  live,
  busy,
  onChange,
  onWrite,
}: {
  to: string | null;
  email: Email | null;
  /** The page's link works, so the email may go. */
  live: boolean;
  busy: "email" | "other" | null;
  onChange: (email: Email) => void;
  onWrite: () => Promise<unknown>;
}) {
  return (
    <>
      {!email ? (
        <>
          <p className="m-0 text-sm text-pw-ink2">A short email with the page link, written from the call and your outcome. You send it from your own email.</p>
          <button type="button" onClick={onWrite} disabled={busy !== null} className={cn(secondaryAction, "min-h-11 self-start")}>
            {busy === "email" ? "Writing…" : "Write The Email"}
          </button>
        </>
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-3">
            <p className="m-0 text-sm text-pw-ink2">{to ? `To ${to}` : "This booking has no email address, so you add it in your own email."}</p>
            <button type="button" onClick={onWrite} disabled={busy !== null} className="flex-none cursor-pointer text-sm font-semibold text-pw-accent hover:underline disabled:opacity-60">
              {busy === "email" ? "Writing…" : "Write It Again"}
            </button>
          </div>
          <EmailFields to={to} email={email} live={live} onChange={onChange} />
        </>
      )}
    </>
  );
}
