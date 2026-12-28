"use client";

import { CLOSENESS, CLOSENESS_HINTS, CLOSENESS_NAMES, type Closeness } from "@prepwon/domain";
import { FileUp, UserPlus } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CONTACTS_AT_ONCE, readContactsFile } from "@/lib/contacts-file";
import { cn } from "@/lib/utils";
import { addContacts } from "./actions";

const MAX_FILE = 50 * 1024 * 1024;
const people = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "person" : "people"}`;

type Note = { text: string; bad?: boolean };

/** A contacts file, read here in the browser, or one person typed in. */
export function AddPeople() {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);

  async function read(picked: File | undefined) {
    if (!picked) return;
    setBusy(true);
    setNote(null);
    let added = 0;
    let already = 0;
    try {
      const found = picked.size > MAX_FILE ? [] : readContactsFile(await picked.text());
      if (found.length === 0) {
        setNote({ text: "No contacts found in that file. Use a .csv or .vcf contacts file.", bad: true });
        return;
      }
      for (let i = 0; i < found.length; i += CONTACTS_AT_ONCE) {
        const result = await addContacts(found.slice(i, i + CONTACTS_AT_ONCE));
        if (!result.ok) {
          setNote({ text: `${people(added)} added. ${result.error}`, bad: true });
          return;
        }
        added += result.added;
        already += result.already;
      }
      setNote({ text: already ? `${added.toLocaleString("en-US")} added, ${already.toLocaleString("en-US")} already on your list.` : `${people(added)} added.` });
    } catch {
      setNote({ text: `${people(added)} added before something went wrong. Add the file again to finish.`, bad: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {note && (
        <p role={note.bad ? "alert" : "status"} className={cn("m-0 text-sm font-semibold", note.bad ? "text-pw-warn" : "text-pw-ink2")}>
          {note.text}
        </p>
      )}
      <button type="button" disabled={busy} onClick={() => file.current?.click()} className={primaryAction}>
        <FileUp className="size-4" aria-hidden="true" />
        {busy ? "Adding People…" : "Add Contacts File"}
      </button>
      <input
        ref={file}
        type="file"
        accept=".csv,.vcf,text/csv,text/vcard,text/x-vcard"
        aria-label="Contacts File"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          void read(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <AddOne onAdded={(text) => setNote({ text })} />
    </div>
  );
}

function AddOne({ onAdded }: { onAdded: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    const [name, email, phone] = [text("name"), text("email"), text("phone")];
    if (!name) return setError("Add their name.");
    setSaving(true);
    try {
      const result = await addContacts([{ name, emails: email ? [email] : [], phones: phone ? [phone] : [], link: null }], text("closeness") as Closeness);
      if (!result.ok) return setError(result.error);
      if (!result.added) return setError(`${name} is already on your list.`);
      setOpen(false);
      onAdded(`${name} added.`);
    } catch {
      setError("That didn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
    >
      <DialogTrigger className={secondaryAction}>
        <UserPlus className="size-4" aria-hidden="true" /> Add A Person
      </DialogTrigger>
      <DialogContent className="border-pw-line bg-pw-panel text-pw-ink">
        <DialogHeader className="text-left">
          <DialogTitle>Add A Person</DialogTitle>
          <DialogDescription className="text-pw-ink2">Someone you know. An email or a phone number is enough to write to them.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void add(e)} noValidate className="flex flex-col gap-4">
          <Field name="name" label="Name" autoComplete="off" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="email" label="Email" type="email" autoComplete="off" />
            <Field name="phone" label="Phone" type="tel" autoComplete="off" />
          </div>
          <fieldset className="m-0 grid gap-1.5 border-0 p-0">
            <legend className="mb-1.5 p-0 text-sm font-bold text-pw-ink">How Close Are You?</legend>
            {CLOSENESS.map((c) => (
              <label key={c} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-pw-8 border border-pw-line px-3 py-1.5 has-checked:bg-pw-hl">
                <input type="radio" name="closeness" value={c} defaultChecked={c === "close"} className="size-4 accent-pw-accent" />
                <span className="min-w-0 leading-tight">
                  <span className="block text-sm font-semibold text-pw-ink">{CLOSENESS_NAMES[c]}</span>
                  <span className="block text-xs text-pw-ink2">{CLOSENESS_HINTS[c]}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {error && (
            <p role="alert" className="m-0 text-sm font-semibold text-pw-warn">
              {error}
            </p>
          )}
          <button type="submit" disabled={saving} className={cn(primaryAction, "min-h-11")}>
            {saving ? "Adding…" : "Add Person"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ name, label, ...input }: { name: string; label: string } & React.ComponentProps<"input">) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={`add-${name}`} className="text-sm font-bold text-pw-ink">
        {label}
      </Label>
      <Input id={`add-${name}`} name={name} maxLength={200} className="min-h-11 border-pw-ink3" {...input} />
    </div>
  );
}
