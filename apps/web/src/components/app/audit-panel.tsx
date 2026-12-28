"use client";

import { AUDIT_LABELS, AUDIT_PERIOD_NAMES, AUDIT_PERIODS, AUDIT_STAGE_NAMES, type AuditPeriod, amountsText, type ContactCounts, hasPrice, money, PEOPLE_MEANS, PEOPLE_STAGES, percent, type PricedService } from "@prepwon/domain";
import { useId, useRef, useState } from "react";
import { Chip, Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { type AuditForm, fromAuditForm, readContacts, type RepAudit, toAuditForm } from "@/lib/audit";
import { cn } from "@/lib/utils";

const field =
  "min-h-11 rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";
const note = "m-0 text-sm text-pw-ink2";
const heading = "m-0 text-sm font-bold text-pw-ink";

const FROM = { none: "Not Given Yet", log: "The Owner's Phone Log", test: "A Test The Owner Agreed To" } as const;

function Choice({ id, label, value, options, placeholder = "Choose One", onChange }: { id: string; label: string; value: string; options: { value: string; label: string }[]; placeholder?: string; onChange: (value: string) => void }) {
  return (
    <div className="grid min-w-0 grid-cols-1 content-start gap-1.5">
      <Label id={id} className={heading}>
        {label}
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-labelledby={id} className={cn(field, "w-full min-w-0 data-[size=default]:h-11")}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** The owner's contact export, counted here in the browser. Its counts become findings when the audit is saved. */
function ContactList({ counts, change }: { counts: ContactCounts | null; change: (counts: ContactCounts | null) => void }) {
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const read = async (picked: File | undefined) => {
    if (!picked) return;
    const r = await readContacts(picked);
    setError("error" in r ? r.error : null);
    if ("counts" in r) change(r.counts);
  };
  return (
    <section aria-labelledby={id} className="grid gap-3 border-t border-pw-line pt-4">
      <h3 id={id} className="m-0 text-base font-extrabold text-pw-ink">
        The Owner&apos;s Contact List
      </h3>
      <p className={note}>Ask for a CSV export of their contacts with tags, purchases and dates. It is counted on your computer and not kept. The page gets counts, never names.</p>
      {counts && (
        <dl aria-label="People Counted" className="m-0 grid grid-cols-2 gap-x-6 text-sm sm:grid-cols-4">
          {PEOPLE_STAGES.map((s) => (
            <div key={s} className="border-t border-pw-line py-2">
              <dt className="text-pw-ink2">{PEOPLE_MEANS[s].name}</dt>
              <dd className="m-0 text-lg font-extrabold text-pw-ink tabular-nums">{counts.stages[s].toLocaleString("en-US")}</dd>
            </div>
          ))}
        </dl>
      )}
      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-pw-warn">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => file.current?.click()} className={secondaryAction}>
          {counts ? "Count Another File" : "Choose A CSV File"}
        </button>
        {counts && (
          <button type="button" onClick={() => change(null)} className={secondaryAction}>
            Take It Off
          </button>
        )}
      </div>
      <input
        ref={file}
        type="file"
        accept=".csv,text/csv"
        aria-label="Contact List File"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          void read(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </section>
  );
}

/** The rep makes the lead leak audit from the report and the call, adds the owner's numbers, and shares it. */
export function AuditPanel({ bookingId, initial, services }: { bookingId: string; initial: RepAudit; services: PricedService[] }) {
  const id = useId();
  const [state, setState] = useState(initial);
  const [form, setForm] = useState<AuditForm | null>(initial.audit && toAuditForm(initial.audit.inputs));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);

  async function call(label: string, method: string, path = "", body?: unknown): Promise<RepAudit | null> {
    setBusy(label);
    setError(null);
    try {
      const res = await fetch(`/api/audits/${bookingId}${path}`, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
      const data = (await res.json().catch(() => ({}))) as RepAudit & { message?: string };
      if (!res.ok) throw new Error(data.message ?? "That did not work. Try again.");
      setState(data);
      if (data.audit) setForm(toAuditForm(data.audit.inputs));
      return data;
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work. Try again.");
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function save(): Promise<RepAudit | null> {
    const read = fromAuditForm(form!);
    if ("inputs" in read) return call("save", "PUT", "", read.inputs);
    setError(read.problem);
    return null;
  }

  const a = state.audit;
  const live = !!a?.publishedAt;
  const unsaved = !!a && !!form && JSON.stringify(form) !== JSON.stringify(toAuditForm(a.inputs));
  const change = (part: Partial<AuditForm>) => {
    setError(null);
    setForm((f) => f && { ...f, ...part });
  };
  const problem = error && (
    <p role="alert" className="m-0 w-full text-sm font-semibold text-pw-warn">
      {error}
    </p>
  );
  const priced = services.filter(hasPrice);
  const leaks = a && form ? a.findings.filter((f) => f.leak && !form.removed.includes(f.id)) : [];
  // A leak switched off here can no longer be the one the fix is for.
  const leakId = form?.leakId ?? a?.page.fix?.leak?.id;
  const total = a ? a.page.findings.filter((f) => f.leak).length : 0;
  const asks = a ? a.page.findings.filter((f) => f.label === "ask").length : 0;
  const number = (key: "total" | "missed" | "slow" | "quiet" | "rate" | "sale", label: string, placeholder = "", hint?: string) =>
    form && (
      <div className="grid min-w-0 content-start gap-1.5">
        <Label htmlFor={`${id}-${key}`} className={heading}>
          {label}
        </Label>
        <Input id={`${id}-${key}`} inputMode={key === "rate" || key === "sale" ? "decimal" : "numeric"} placeholder={placeholder} value={form[key]} onChange={(e) => change({ [key]: e.target.value })} className={field} />
        {hint && <p className={note}>{hint}</p>}
      </div>
    );

  return (
    <Panel className="@container flex min-w-0 flex-col">
      <PanelHead title="Lead Leak Audit" aside={a ? live ? <Chip tone="accent">Link Live</Chip> : <Chip>Draft</Chip> : null} />
      <div className="flex grow flex-col gap-4 px-4 pb-5 sm:px-5">
        {!a || !form ? (
          <>
            <p className={note}>
              One page for the owner: where enquiries can get lost from first contact to booked job, what each finding rests on, what it can cost and what to fix first. It comes from the report, the call and the owner&apos;s own numbers.
            </p>
            {problem}
            <button type="button" onClick={() => call("make", "POST", "/make")} disabled={busy !== null} className={cn(primaryAction, "mt-auto min-h-11 self-start")}>
              {busy === "make" ? "Making…" : "Make The Audit"}
            </button>
          </>
        ) : (
          <>
            <p className={note}>
              {total} {total === 1 ? "leak" : "leaks"} to look at, {asks} {asks === 1 ? "question" : "questions"} for the owner and {a.page.notChecked.length} {a.page.notChecked.length === 1 ? "check" : "checks"} without an answer.{" "}
              {live ? (a.changed ? "Your changes are not shared yet." : "") : "Only you can see the page until you share it."}
            </p>
            <div>
              <h3 className={heading}>First Fix</h3>
              {a.page.fix ? (
                <p className={cn(note, "mt-1 flex flex-wrap justify-between gap-x-6")}>
                  <span className="text-pw-ink">{a.page.fix.name}</span>
                  <span className="tabular-nums">{amountsText(a.page.fix, "")}</span>
                </p>
              ) : (
                <p className={cn(note, "mt-1")}>
                  The page ends with one fix and its price.{" "}
                  <a href="/app/playbooks" className="text-pw-accent underline">
                    Set a price on a service
                  </a>{" "}
                  to share it.
                </p>
              )}
            </div>
            <div className="mt-auto flex flex-wrap gap-2">
              <a href={live && !a.changed ? state.url! : `${state.url}&draft=1`} target="_blank" rel="noreferrer noopener" className={secondaryAction}>
                {live && !a.changed ? "Open The Audit" : "See The Audit"}
              </a>
              {live && (
                <button
                  type="button"
                  className={secondaryAction}
                  onClick={async () => {
                    await navigator.clipboard.writeText(state.url!);
                    setCopied(true);
                  }}
                >
                  {copied ? "Audit Link Copied" : "Copy Audit Link"}
                </button>
              )}
              <SidePanel
                title="Change The Audit"
                open={open}
                onOpenChange={setOpen}
                trigger={
                  <button type="button" className={secondaryAction}>
                    Change The Audit
                  </button>
                }
                footer={
                  <>
                    {problem}
                    <button type="button" onClick={async () => (await save()) && setOpen(false)} disabled={busy !== null} className={primaryAction}>
                      {busy === "save" ? "Saving…" : "Save The Audit"}
                    </button>
                  </>
                }
              >
                <section aria-labelledby={`${id}-numbers`} className="grid gap-4">
                  <div className="grid gap-1">
                    <h3 id={`${id}-numbers`} className="m-0 text-base font-extrabold text-pw-ink">
                      The Owner&apos;s Numbers
                    </h3>
                    <p className={note}>Add only what the owner gave you. A number left empty becomes a question on the page, or a usual number shown as a range.</p>
                  </div>
                  <Choice id={`${id}-from`} label="Where The Call Counts Come From" value={form.from} options={Object.entries(FROM).map(([value, label]) => ({ value, label }))} onChange={(from) => change({ from: from as AuditForm["from"] })} />
                  {form.from === "test" && (
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-pw-ink">
                      <input type="checkbox" checked={form.agreed} onChange={(e) => change({ agreed: e.target.checked })} className="size-4 flex-none accent-[var(--pw-accent)]" />
                      The owner agreed to this test on the call
                    </label>
                  )}
                  {form.from !== "none" && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Choice id={`${id}-period`} label="Counted Over" value={form.period} options={AUDIT_PERIODS.map((p) => ({ value: p, label: AUDIT_PERIOD_NAMES[p] }))} onChange={(period) => change({ period: period as AuditPeriod })} />
                      {number("total", form.from === "test" ? "Tests Made" : "All Calls")}
                      {number("missed", "Missed Calls", "", form.from === "test" ? "Test calls nobody answered." : "No answer and no call back.")}
                      {number("slow", "Slow Replies", "", "Waited over an hour for a first reply.")}
                    </div>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    {number("rate", "Enquiries That Become Customers", a.heard.rate ? percent(a.heard.rate.value) : "30%", a.heard.rate ? `From the call: “${a.heard.rate.quote}”` : undefined)}
                    {number("sale", "Average Sale", a.heard.sale ? money(a.heard.sale.value) : "$1,000", a.heard.sale ? `From the call: “${a.heard.sale.quote}”` : undefined)}
                    {number("quiet", "Quotes That Went Quiet", "", "In one month.")}
                  </div>
                </section>

                <ContactList counts={form.contacts} change={(contacts) => change({ contacts })} />

                <section aria-labelledby={`${id}-fix`} className="grid gap-4 border-t border-pw-line pt-4">
                  <h3 id={`${id}-fix`} className="m-0 text-base font-extrabold text-pw-ink">
                    What To Fix First
                  </h3>
                  {priced.length === 0 ? (
                    <p className={note}>Set a price on a service on the Playbooks screen to list it here.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-4">
                      <Choice id={`${id}-service`} label="Service" value={form.serviceId ?? a.page.fix?.serviceId ?? ""} options={priced.map((s) => ({ value: s.id, label: `${s.name}, ${amountsText(s, "")}` }))} onChange={(serviceId) => change({ serviceId })} />
                      {leaks.length > 0 && <Choice id={`${id}-leak`} label="The Leak It Fixes" value={leaks.some((f) => f.id === leakId) ? leakId! : ""} placeholder="Picked When You Save" options={leaks.map((f) => ({ value: f.id, label: f.title }))} onChange={(leakId) => change({ leakId })} />}
                    </div>
                  )}
                  <p className={note}>
                    {a.page.fee ? `The page shows your audit fee of ${money(a.page.fee.amount)}, off the build within ${a.page.fee.days} days. ` : "The page shows no audit fee. "}
                    <a href="/app/settings?tab=page" className="text-pw-accent underline">
                      {a.page.fee ? "Change The Fee" : "Set A Fee"}
                    </a>
                  </p>
                </section>

                <fieldset className="m-0 flex flex-col gap-1 border-0 border-t border-pw-line p-0 pt-4">
                  <legend className="float-left mb-1 p-0 text-base font-extrabold text-pw-ink">Findings On The Page</legend>
                  <p className={cn(note, "clear-both")}>Switch off any you do not want the owner to get.</p>
                  {a.findings.map((f) => (
                    <label key={f.id} className="flex min-h-11 cursor-pointer items-start gap-3 border-t border-pw-line py-2.5 first-of-type:border-t-0">
                      <Switch checked={!form.removed.includes(f.id)} onCheckedChange={(on) => change({ removed: on ? form.removed.filter((x) => x !== f.id) : [...form.removed, f.id] })} aria-label={f.title} className="mt-0.5 flex-none" />
                      <span className="min-w-0 text-sm [overflow-wrap:anywhere]">
                        <span className="block font-semibold text-pw-ink">{f.title}</span>
                        {f.detail && <span className="mt-0.5 block text-pw-ink2">{f.detail}</span>}
                        {f.cost && <span className="mt-0.5 block text-pw-ink tabular-nums">{f.cost.sum}</span>}
                        <span className="mt-0.5 block text-pw-ink3">
                          {AUDIT_LABELS[f.label]} · {AUDIT_STAGE_NAMES[f.stage]} · {f.source.name}
                        </span>
                      </span>
                    </label>
                  ))}
                </fieldset>

                <section aria-label="Read The Report Again" className="grid gap-2 border-t border-pw-line pt-4">
                  <p className={note}>Has the report or the call changed since? Make the audit again. Saved numbers and choices stay, and the shared page waits for you.</p>
                  <button type="button" onClick={() => call("make", "POST", "/make")} disabled={busy !== null || unsaved} className={cn(secondaryAction, "justify-self-start")}>
                    {busy === "make" ? "Making…" : "Make The Audit Again"}
                  </button>
                </section>
              </SidePanel>
              {(!live || a.changed) && a.page.fix && !unsaved && (
                <button type="button" onClick={() => call("publish", "POST", "/publish")} disabled={busy !== null} className={primaryAction}>
                  {busy === "publish" ? "Sharing…" : live ? "Share The Changes" : "Share The Audit"}
                </button>
              )}
            </div>
            {!open && unsaved && <p className="m-0 text-sm font-semibold text-pw-warn">Your changes to the audit are not saved yet.</p>}
            {!open && problem}
          </>
        )}
      </div>
    </Panel>
  );
}
