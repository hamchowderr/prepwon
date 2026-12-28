"use client";

import { CLOSENESS, CLOSENESS_HINTS, CLOSENESS_NAMES, type Contact, contactStage, type DraftKind, FOLLOW_UP_DAYS, messageFor } from "@prepwon/domain";
import { ChevronRight, Mail, MessageSquare, UserRound } from "lucide-react";
import { useState, useTransition } from "react";
import { LocalTime } from "@/components/app/local-time";
import { Chip, primaryAction, secondaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import { cn } from "@/lib/utils";
import { type Mark, markContact, sortContact } from "./actions";

type Drafts = Record<DraftKind, string>;

const nameOf = (c: Contact) => c.name || c.email!;
const reach = (c: Contact) => c.email ?? c.phone ?? (c.link ? "LinkedIn" : "No email or phone");

function Who({ contact: c }: { contact: Contact }) {
  return (
    <span className="min-w-0 flex-1 leading-tight">
      <span className="block truncate text-sm font-semibold text-pw-ink">{nameOf(c)}</span>
      <span className="block truncate text-xs text-pw-ink3">{c.name ? reach(c) : "No name"}</span>
    </span>
  );
}

const pick = "min-h-9 cursor-pointer rounded-pw-6 border border-pw-line bg-transparent px-2 text-xs font-bold whitespace-nowrap text-pw-ink transition-colors hover:bg-pw-hl aria-pressed:bg-pw-hl disabled:opacity-60";

function Groups({ contact: c, className }: { contact: Contact; className?: string }) {
  const [saving, start] = useTransition();
  return (
    <span role="group" aria-label={`How close are you to ${nameOf(c)}?`} className={cn("grid grid-cols-3 gap-1", className)}>
      {CLOSENESS.map((group) => (
        <button key={group} type="button" title={CLOSENESS_HINTS[group]} aria-pressed={c.closeness === group} disabled={saving} onClick={() => start(() => sortContact(c.id, group))} className={pick}>
          {CLOSENESS_NAMES[group]}
        </button>
      ))}
    </span>
  );
}

/** Someone just added: one press says how close they are. */
export function SortRow({ contact, drafts }: { contact: Contact; drafts: Drafts }) {
  return (
    <div className="flex min-h-12 items-center gap-x-3 gap-y-1.5 px-2 py-1.5 max-sm:flex-col max-sm:items-stretch">
      <ContactPanel contact={contact} due={false} drafts={drafts}>
        <button type="button" className="flex min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left hover:underline">
          <Who contact={contact} />
        </button>
      </ContactPanel>
      <Groups contact={contact} />
    </div>
  );
}

/** One person: pressing the line opens their message and what to mark. */
export function ContactRow({ contact: c, due, drafts }: { contact: Contact; due: boolean; drafts: Drafts }) {
  const stage = contactStage(c);
  return (
    <ContactPanel contact={c} due={due} drafts={drafts}>
      <button type="button" className="flex min-h-12 w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-2 py-1.5 text-left transition-colors hover:bg-pw-hl">
        <Who contact={c} />
        {due ? <Chip tone="accent">Follow-Up</Chip> : stage === "replied" ? <Chip tone="good">Replied</Chip> : c.closeness && <Chip>{CLOSENESS_NAMES[c.closeness]}</Chip>}
        <ChevronRight className="size-4 shrink-0 text-pw-ink3" aria-hidden="true" />
      </button>
    </ContactPanel>
  );
}

function ContactPanel({ contact: c, due, drafts, children }: { contact: Contact; due: boolean; drafts: Drafts; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [saving, start] = useTransition();
  const stage = contactStage(c);
  const mark = (as: Mark) => start(() => markContact(c.id, as));
  // Their first message, their one follow-up when it is due, or nothing to write.
  const kind: DraftKind | null = stage === "write" ? c.closeness : due ? "follow" : null;
  const first = c.name.trim().split(/\s+/)[0] || "Them";
  return (
    <SidePanel
      open={open}
      onOpenChange={setOpen}
      trigger={children}
      title={nameOf(c)}
      footer={
        <>
          {kind && (
            <button type="button" disabled={saving} onClick={() => mark(due ? "follow" : "first")} className={primaryAction}>
              I Wrote To {first}
            </button>
          )}
          {stage === "waiting" && (
            <button type="button" disabled={saving} onClick={() => mark("replied")} className={kind ? secondaryAction : primaryAction}>
              They Replied
            </button>
          )}
          {c.writtenAt && (
            <button type="button" disabled={saving} onClick={() => mark("undo")} className={secondaryAction}>
              Undo Last Mark
            </button>
          )}
          <button type="button" disabled={saving} onClick={() => mark("remove")} className={cn(secondaryAction, "ml-auto")}>
            Remove
          </button>
        </>
      }
    >
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
        {[
          ["Email", c.email],
          ["Phone", c.phone],
        ].map(([label, value]) =>
          value ? (
            <div key={label} className="contents">
              <dt className="text-pw-ink3">{label}</dt>
              <dd className="m-0 break-words text-pw-ink">{value}</dd>
            </div>
          ) : null,
        )}
        {(
          [
            ["Wrote", c.writtenAt],
            ["Followed Up", c.followedUpAt],
            ["Replied", c.repliedAt],
          ] as const
        ).map(([label, at]) =>
          at ? (
            <div key={label} className="contents">
              <dt className="text-pw-ink3">{label}</dt>
              <dd className="m-0 text-pw-ink">
                <LocalTime iso={at} />
              </dd>
            </div>
          ) : null,
        )}
      </dl>
      {(stage === "sort" || stage === "write") && (
        <div className="flex flex-col gap-1.5">
          <p className="m-0 text-sm font-bold text-pw-ink">How Close Are You?</p>
          <Groups contact={c} />
        </div>
      )}
      {kind ? (
        <Message key={`${kind} ${drafts[kind]}`} contact={c} text={messageFor(drafts[kind], c.name)} />
      ) : (
        <p className="m-0 text-sm text-pw-ink2">{nextFor(stage, c)}</p>
      )}
    </SidePanel>
  );
}

function nextFor(stage: ReturnType<typeof contactStage>, c: Contact): string {
  if (stage === "sort") return "Say how close you are, and a message to send shows here.";
  if (stage === "replied") return "Thank them. If they named someone, tell them later how it went, whether or not it became a sale.";
  return c.followedUpAt ? "You wrote twice. There is nothing more to send." : `If there is no reply, a follow-up shows ${FOLLOW_UP_DAYS} days after your message.`;
}

/** The message to send, theirs to change. Email and Text open the person's own apps with it filled in. */
function Message({ contact: c, text: draft }: { contact: Contact; text: string }) {
  const [text, setText] = useState(draft);
  const [copied, setCopied] = useState<boolean | null>(null);
  const body = encodeURIComponent(text);
  return (
    <div className="flex flex-col gap-3">
      <textarea
        aria-label="Message"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setCopied(null);
        }}
        className="field-sizing-content min-h-48 w-full resize-none rounded-pw-8 border border-pw-ink3 bg-pw-surface px-3.5 py-2.5 text-base text-pw-ink outline-none focus-visible:border-pw-accent"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={secondaryAction}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "Copied" : "Copy Message"}
        </button>
        {c.email && (
          <a href={`mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent("Some news from me")}&body=${body.replaceAll("%0A", "%0D%0A")}`} className={secondaryAction}>
            <Mail className="size-4" aria-hidden="true" /> Open In Email
          </a>
        )}
        {c.phone && (
          <a href={`sms:${c.phone.replace(/[^\d+]/g, "")}?&body=${body}`} className={secondaryAction}>
            <MessageSquare className="size-4" aria-hidden="true" /> Open In Texts
          </a>
        )}
        {c.link && (
          <a href={c.link} target="_blank" rel="noreferrer" className={secondaryAction}>
            <UserRound className="size-4" aria-hidden="true" /> LinkedIn Profile
          </a>
        )}
      </div>
      <p role={copied === false ? "alert" : undefined} className={cn("m-0 text-sm", copied === false ? "font-semibold text-pw-warn" : "text-pw-ink2")}>
        {copied === false ? "Your browser didn't allow copying. Select the message and copy it." : c.closeness === "close" ? "A call or a voice note works too. Send it, then mark it here." : "Send it yourself, then mark it here."}
      </p>
    </div>
  );
}
