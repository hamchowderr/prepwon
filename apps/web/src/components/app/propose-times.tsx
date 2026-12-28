"use client";

import { twoTimes, twoTimesEmail } from "@prepwon/domain";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";
import { field, mailtoHref } from "./follow-up-email";
import { primaryAction, secondaryAction } from "./parts";
import { SidePanel } from "./side-panel";

/** `2027-01-05T10:00`, the value of a date and time field, on this computer's clock. */
const inputValue = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

const spoken = (value: string) =>
  new Date(value).toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });

function TimesEmail({ name, email }: { name: string; email: string | null }) {
  const id = useId();
  const [times, setTimes] = useState(() => twoTimes(new Date()).map(inputValue));
  const [copied, setCopied] = useState(false);
  const { subject, body } = twoTimesEmail(name, times.filter(Boolean).map(spoken));
  return (
    <>
      <p className="m-0 text-sm text-pw-ink2">The call ended with no next step. Pick two times you have open, then send this from your own email.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {times.map((t, i) => (
          <div key={i} className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={`${id}-${i}`} className="text-sm font-bold text-pw-ink">
              {i ? "Second Time" : "First Time"}
            </label>
            <input
              id={`${id}-${i}`}
              type="datetime-local"
              value={t}
              onChange={(e) => {
                setCopied(false);
                setTimes(times.map((x, j) => (j === i ? e.target.value : x)));
              }}
              className={cn(field, "min-h-11 dark:scheme-dark")}
            />
          </div>
        ))}
      </div>
      <section aria-label="Email" className="rounded-pw-10 border border-pw-line p-4">
        <p className="m-0 text-sm font-bold text-pw-ink">{subject}</p>
        <p className="m-0 mt-3 text-sm whitespace-pre-line text-pw-ink">{body}</p>
      </section>
      <div className="flex flex-wrap gap-2">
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
        <a href={mailtoHref(email, subject, body)} className={primaryAction}>
          Open In Email
        </a>
      </div>
    </>
  );
}

/** A call that ended with nothing agreed: a short email with two times, which the rep sends. */
export function ProposeTimes(prospect: { name: string; email: string | null }) {
  return (
    <SidePanel
      title="Propose Two Times"
      trigger={
        <button type="button" className={secondaryAction}>
          Propose Two Times
        </button>
      }
    >
      <TimesEmail name={prospect.name} email={prospect.email} />
    </SidePanel>
  );
}
