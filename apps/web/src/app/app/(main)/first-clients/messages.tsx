"use client";

import { type AboutWork, CLOSENESS_HINTS, CLOSENESS_NAMES, DRAFT_KINDS, type DraftKind, FIRST_NAME, FOLLOW_UP_DAYS } from "@prepwon/domain";
import { ChevronRight } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { Chip, Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import { Label } from "@/components/ui/label";
import { saveAbout, saveDraft } from "./actions";

const NAMES: Record<DraftKind, string> = { ...CLOSENESS_NAMES, follow: "Follow-Up" };
const HINTS: Record<DraftKind, string> = { ...CLOSENESS_HINTS, follow: `Once, after ${FOLLOW_UP_DAYS} days with no reply` };

const box = "field-sizing-content w-full resize-none rounded-pw-8 border border-pw-ink3 bg-pw-surface px-3.5 py-2.5 text-base text-pw-ink outline-none focus-visible:border-pw-accent";

const Row = ({ name, hint, chip, ...button }: { name: string; hint: string; chip?: React.ReactNode } & React.ComponentProps<"button">) => (
  <button type="button" {...button} className="flex min-h-12 w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-2 py-1.5 text-left transition-colors hover:bg-pw-hl">
    <span className="min-w-0 flex-1 leading-tight">
      <span className="block text-sm font-semibold text-pw-ink">{name}</span>
      <span className="block truncate text-xs text-pw-ink3">{hint}</span>
    </span>
    {chip}
    <ChevronRight className="size-4 shrink-0 text-pw-ink3" aria-hidden="true" />
  </button>
);

/** What the builder says about their work, and the draft each group gets from it. */
export function MessageRows({ about, drafts, own }: { about: AboutWork; drafts: Record<DraftKind, string>; own: DraftKind[] }) {
  const told = Boolean(about.what && about.why && about.who);
  return (
    <Panel aria-labelledby="messages-title">
      <PanelHead id="messages-title" title="Your Messages" />
      <ul className="m-0 list-none px-2 pb-2 sm:px-3" aria-label="Your Messages">
        <li className="border-t border-pw-line">
          <About about={about} trigger={<Row name="About Your Work" hint="What you do, why, and who you help" chip={!told && <Chip tone="warn">Fill In</Chip>} />} />
        </li>
        {DRAFT_KINDS.map((kind) => (
          <li key={kind} className="border-t border-pw-line">
            <Draft kind={kind} draft={drafts[kind]} own={own.includes(kind)} trigger={<Row name={NAMES[kind]} hint={HINTS[kind]} chip={own.includes(kind) && <Chip>Yours</Chip>} />} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Closes the panel once its save is done, and says so when it fails. */
function useSave() {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, start] = useTransition();
  const save = (run: () => Promise<void>) =>
    start(async () => {
      setFailed(false);
      try {
        await run();
        setOpen(false);
      } catch {
        setFailed(true);
      }
    });
  const error = failed && (
    <p role="alert" className="m-0 w-full text-sm font-semibold text-pw-warn">
      That didn&apos;t save. Try again.
    </p>
  );
  return { open, setOpen, saving, save, error };
}

const FIELDS: { key: keyof AboutWork; label: string; help: string; example: string }[] = [
  { key: "what", label: "What You're Working On", help: "Finishes “I'm working on …”", example: "a phone system that answers after hours and books the job" },
  { key: "why", label: "Why You Started", help: "Your own reason, in a sentence.", example: "My dad's shop kept missing calls while he was on a job." },
  { key: "who", label: "Who You Help", help: "Finishes “I'd like to help …”", example: "plumbing companies with 5 to 20 people" },
];

function About({ about, trigger }: { about: AboutWork; trigger: React.ReactNode }) {
  const id = useId();
  const { open, setOpen, saving, save, error } = useSave();
  return (
    <SidePanel
      open={open}
      onOpenChange={setOpen}
      trigger={trigger}
      title="About Your Work"
      footer={
        <>
          {error}
          <button type="submit" form={id} disabled={saving} className={primaryAction}>
            {saving ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <p className="m-0 text-sm text-pw-ink2">Every draft is written from these three answers. A draft you changed keeps your words.</p>
      <form
        id={id}
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const text = (key: string) => String(form.get(key) ?? "");
          save(() => saveAbout({ what: text("what"), why: text("why"), who: text("who") }));
        }}
      >
        {FIELDS.map(({ key, label, help, example }) => (
          <div key={key} className="grid gap-1.5">
            <Label htmlFor={`${id}-${key}`} className="text-sm font-bold text-pw-ink">
              {label}
            </Label>
            <textarea id={`${id}-${key}`} name={key} rows={2} maxLength={500} defaultValue={about[key]} placeholder={example} aria-describedby={`${id}-${key}-help`} className={box} />
            <p id={`${id}-${key}-help`} className="m-0 text-xs text-pw-ink3">
              {help}
            </p>
          </div>
        ))}
      </form>
    </SidePanel>
  );
}

function Draft({ kind, draft, own, trigger }: { kind: DraftKind; draft: string; own: boolean; trigger: React.ReactNode }) {
  const id = useId();
  const { open, setOpen, saving, save, error } = useSave();
  return (
    <SidePanel
      open={open}
      onOpenChange={setOpen}
      trigger={trigger}
      title={`${NAMES[kind]} Message`}
      footer={
        <>
          {error}
          <button type="submit" form={id} disabled={saving} className={primaryAction}>
            {saving ? "Saving…" : "Save"}
          </button>
          {own && (
            <button type="button" disabled={saving} onClick={() => save(() => saveDraft(kind, ""))} className={secondaryAction}>
              Use Prepwon&apos;s Draft
            </button>
          )}
        </>
      }
    >
      <p className="m-0 text-sm text-pw-ink2">
        {HINTS[kind]}. {FIRST_NAME} becomes each person&apos;s first name.
      </p>
      <form
        id={id}
        onSubmit={(e) => {
          e.preventDefault();
          const text = String(new FormData(e.currentTarget).get("text") ?? "");
          save(() => saveDraft(kind, text));
        }}
      >
        <textarea key={draft} name="text" defaultValue={draft} maxLength={5_000} aria-label={`${NAMES[kind]} Message`} className={`${box} min-h-64`} />
      </form>
    </SidePanel>
  );
}
