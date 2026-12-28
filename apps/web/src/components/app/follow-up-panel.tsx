"use client";

import { type BlockKey, type PriceLine, type PricedService, amountsText, lineText, trialText, chargeText, SECTION_HEADINGS, SECTION_KINDS, type SectionKind } from "@prepwon/domain";
import { useId, useState } from "react";
import { Chip, Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { type Email, FollowUpEmail, mailtoHref } from "@/components/app/follow-up-email";
import { LocalTime } from "@/components/app/local-time";
import { SidePanel } from "@/components/app/side-panel";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Switch } from "@/components/ui/switch";
import type { FollowUp, RepFollowUp } from "@/lib/follow-up";
import { cn } from "@/lib/utils";

const field =
  "w-full rounded-pw-8 border border-pw-ink3 bg-pw-surface px-3.5 py-2.5 text-base text-pw-ink outline-none focus-visible:border-pw-accent";

type Draft = { headline: string; intro: string; sections: Record<SectionKind, string>; serviceIds: string[]; trialIds: string[]; payUrl: string; hidden: BlockKey[]; email: Email | null };

/** The list with `id` in it or not, the rest in place. */
const withId = (ids: string[], id: string, on: boolean) => [...ids.filter((x) => x !== id), ...(on ? [id] : [])];

const trialIds = (lines: PriceLine[]) => lines.flatMap((l) => (l.trial ? [l.serviceId] : []));

function toDraft(f: FollowUp): Draft {
  const sections = Object.fromEntries(SECTION_KINDS.map((k) => [k, f.page.sections.find((s) => s.kind === k)?.body ?? ""])) as Record<SectionKind, string>;
  return {
    headline: f.page.headline,
    intro: f.page.intro,
    sections,
    serviceIds: f.page.lines.map((l) => l.serviceId),
    trialIds: trialIds(f.page.lines),
    payUrl: f.pay?.source === "rep" ? f.pay.url : "",
    hidden: f.page.hidden ?? [],
    email: f.email && { subject: f.email.subject, body: f.email.body },
  };
}

/** Where the page's pay button goes: the org's Stripe link, the rep's own, or nothing yet. */
function PayNote({ f, stripe }: { f: FollowUp; stripe: RepFollowUp["stripe"] }) {
  const text = "m-0 text-sm text-pw-ink2";
  if (f.pay?.source === "stripe")
    return (
      <p className={text}>
        Stripe pay link for {f.pay.amount === null ? "the chosen services" : chargeText({ once: f.pay.amount, monthly: f.pay.monthly ?? 0 })}:{" "}
        <a href={f.pay.url} target="_blank" rel="noreferrer noopener" className="break-all text-pw-accent underline">
          {f.pay.url}
        </a>
        . {f.pay.monthly ? "The first month is due when they pay. " : ""}It is remade when a price changes. Paste a link below to use your own instead.
      </p>
    );
  if (f.pay?.source === "rep") return <p className={text}>The page&apos;s Pay Now button opens this link. Clear it to stop.</p>;
  if (stripe === "connected")
    return <p className={text}>When the page goes live, Prepwon makes a pay link in your Stripe for the one-time and monthly prices. Or paste your own below.</p>;
  if (stripe === "unavailable") return <p className={text}>Paste a link where the prospect can pay, such as a Stripe or PayPal link.</p>;
  return (
    <p className={text}>
      Paste a link where the prospect can pay, such as a Stripe or PayPal link. Or{" "}
      <a href="/app/connections?open=stripe" className="text-pw-accent underline">
        connect Stripe
      </a>{" "}
      and Prepwon makes one for you.
    </p>
  );
}

function PriceList({ services }: { services: PricedService[] }) {
  if (services.length === 0) return <p className="m-0 mt-1 text-sm text-pw-ink2">None chosen.</p>;
  return (
    <ul className="m-0 mt-1 grid w-fit max-w-full list-none grid-cols-[minmax(0,auto)_auto] gap-x-6 gap-y-1 p-0 text-sm">
      {services.map((s) => (
        <li key={s.id} className="col-span-2 grid grid-cols-subgrid">
          <span className="text-pw-ink">{s.name}</span>
          <span className="text-right text-pw-ink2 tabular-nums">{lineText(s, "No Price Set")}</span>
        </li>
      ))}
    </ul>
  );
}

/** The rep writes, edits and sends the prospect's follow-up page, and sees when it is opened and accepted. */
export function FollowUpPanel({ bookingId, initial, services, picked }: { bookingId: string; initial: RepFollowUp | null; services: PricedService[]; picked: PricedService[] }) {
  const id = useId();
  const [state, setState] = useState<RepFollowUp | null>(initial);
  const [draft, setDraft] = useState<Draft | null>(initial?.followUp ? toDraft(initial.followUp) : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState<"page" | "email" | null>(null);
  const base = `/api/follow-ups/${bookingId}`;

  async function call(label: string, path: string, method: string, body?: unknown): Promise<RepFollowUp | null> {
    setBusy(label);
    setError(null);
    try {
      const res = await fetch(path, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
      const data = (await res.json().catch(() => ({}))) as RepFollowUp & { message?: string };
      if (!res.ok) throw new Error(data.message ?? "That did not work. Try again.");
      setState(data);
      if (data.followUp) setDraft(toDraft(data.followUp));
      if (data.payError) setError(data.payError);
      return data;
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work. Try again.");
      return null;
    } finally {
      setBusy(null);
    }
  }

  const edit = () =>
    draft && {
      headline: draft.headline,
      intro: draft.intro,
      sections: SECTION_KINDS.map((kind) => ({ kind, body: draft.sections[kind] })).filter((s) => s.body.trim()),
      serviceIds: draft.serviceIds,
      trialIds: draft.trialIds,
      payUrl: draft.payUrl.trim(),
      hidden: draft.hidden,
      ...(draft.email && { email: draft.email }),
    };
  const save = () => call("save", base, "PUT", edit());
  /** From a side panel: closes it once saved, and keeps it open on what went wrong. */
  const saveAndClose = async () => {
    const done = await save();
    if (done && !done.payError) setOpen(null);
  };
  /** One press: the link works for the prospect, and the rep's own mail opens with the email filled in. */
  const approve = async () => {
    const done = (await save()) && (await call("publish", `${base}/publish`, "POST"));
    const email = done?.followUp?.email;
    // A page whose pay link failed is worth a look before it goes.
    if (email && !done.payError) window.location.assign(mailtoHref(email.to, email.subject, email.body));
  };

  const f = state?.followUp ?? null;
  const status = !f ? null : f.acceptedAt ? <Chip tone="good">Accepted</Chip> : f.opens > 0 ? <Chip tone="good">Opened</Chip> : f.status === "published" ? <Chip tone="accent">Link Live</Chip> : <Chip>Draft</Chip>;
  const live = f?.status === "published";
  const unsaved = !!f && !!draft && JSON.stringify(draft) !== JSON.stringify(toDraft(f));
  const chosen = draft ? services.filter((s) => draft.serviceIds.includes(s.id)).map((s) => (draft.trialIds.includes(s.id) ? s : { ...s, trial: null })) : [];
  const problem = error && <p className="m-0 w-full text-sm font-semibold text-pw-warn">{error}</p>;
  const saveButton = (onClick: () => unknown, label = live ? "Update The Page" : "Save Changes") => (
    <button type="button" onClick={onClick} disabled={busy !== null} className={secondaryAction}>
      {busy === "save" ? "Saving…" : label}
    </button>
  );

  return (
    <Panel className="@container flex min-w-0 flex-col">
      <PanelHead title="Follow-Up Page" aside={status} />
      <div className="flex grow flex-col gap-4 px-4 pb-5 sm:px-5">
        {!f || !draft ? (
          <>
            <p className="m-0 text-sm text-pw-ink2">
              One page for the prospect after the call: their goal, the gap, what you will build and your prices. Prepwon writes it from the report, the call and
              your services, with an email to send it. You approve both before anything goes out.
            </p>
            {picked.length > 0 && (
              <section aria-labelledby={`${id}-picked`}>
                <h3 id={`${id}-picked`} className="m-0 text-sm font-bold text-pw-ink">
                  Services The Report Picked
                </h3>
                <PriceList services={picked} />
                <p className="m-0 mt-1 text-sm text-pw-ink2">You can change them once the page is written.</p>
              </section>
            )}
            <button type="button" onClick={() => call("draft", `${base}/draft`, "POST")} disabled={busy !== null} className={cn(primaryAction, "mt-auto min-h-11 self-start")}>
              {busy === "draft" ? "Writing…" : "Write The Follow-Up Page"}
            </button>
          </>
        ) : (
          <>
            <p className="m-0 text-sm text-pw-ink2">
              {f.acceptedAt ? (
                <>
                  Accepted by {f.acceptedName} on <LocalTime iso={f.acceptedAt} />.
                </>
              ) : f.opens > 0 && f.lastOpenedAt ? (
                <>
                  Opened {f.opens} {f.opens === 1 ? "time" : "times"}, last <LocalTime iso={f.lastOpenedAt} />.
                </>
              ) : live ? (
                "Not opened yet."
              ) : (
                "Only you can see the page until you approve it."
              )}
            </p>
            <section aria-labelledby={`${id}-chosen`}>
              <h3 id={`${id}-chosen`} className="m-0 text-sm font-bold text-pw-ink">
                Services On The Page
              </h3>
              <PriceList services={chosen} />
            </section>
            {/* Rows of two, or one of three where it fits; an odd last button takes the whole row, so none is left beside a gap. */}
            <div className={cn("mt-auto grid w-fit grid-cols-2 gap-2 [&>:last-child:nth-child(odd)]:col-span-2", !live && !unsaved && "@md:grid-cols-3 @md:[&>:last-child:nth-child(odd)]:col-span-1")}>
              {state?.url && (
                <a href={state.url} target="_blank" rel="noreferrer noopener" className={secondaryAction}>
                  {live ? "Open The Page" : "See The Page"}
                </a>
              )}
              {live && state?.url && (
                <button
                  type="button"
                  className={secondaryAction}
                  onClick={async () => {
                    await navigator.clipboard.writeText(state.url!);
                    setCopied(true);
                  }}
                >
                  {copied ? "Link Copied" : "Copy Link"}
                </button>
              )}
              <SidePanel
                title="Change The Page"
                open={open === "page"}
                onOpenChange={(on) => setOpen(on ? "page" : null)}
                trigger={
                  <button type="button" className={secondaryAction}>
                    Change The Page
                  </button>
                }
                footer={
                  <>
                    {problem}
                    {saveButton(saveAndClose)}
                  </>
                }
              >
                <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
                  <legend className="mb-1.5 p-0 text-sm font-bold text-pw-ink">Services And Prices</legend>
                  {services.length === 0 && <p className="m-0 text-sm text-pw-ink2">Add your services and prices on the Playbooks screen to list them here.</p>}
                  {services.map((s) => (
                    <div key={s.id} className="border-t border-pw-line first-of-type:border-t-0">
                      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-1">
                        <span className="flex min-w-0 items-center gap-3">
                          <input
                            type="checkbox"
                            checked={draft.serviceIds.includes(s.id)}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                serviceIds: withId(draft.serviceIds, s.id, e.target.checked),
                                // Its trial comes with it; the switch below takes it off again.
                                trialIds: withId(draft.trialIds, s.id, e.target.checked && !!s.trial),
                              })
                            }
                            className="size-4 flex-none accent-[var(--pw-accent)]"
                          />
                          <span className="truncate text-sm text-pw-ink">{s.name}</span>
                        </span>
                        <span className="flex-none text-sm text-pw-ink2 tabular-nums">{amountsText(s, "No Price Set")}</span>
                      </label>
                      {s.trial && draft.serviceIds.includes(s.id) && (
                        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 pb-1 pl-7 text-sm text-pw-ink">
                          <span>Offer The Trial, {trialText(s.trial)}</span>
                          <Switch
                            checked={draft.trialIds.includes(s.id)}
                            onCheckedChange={(on) => setDraft({ ...draft, trialIds: withId(draft.trialIds, s.id, on) })}
                            aria-label={`Offer the trial of ${s.name}`}
                            className="flex-none"
                          />
                        </label>
                      )}
                    </div>
                  ))}
                </fieldset>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${id}-pay`} className="text-sm font-bold text-pw-ink">
                    {state?.stripe === "connected" ? "Your Own Pay Link (Optional)" : "Pay Link"}
                  </label>
                  <PayNote f={f} stripe={state?.stripe ?? "unavailable"} />
                  <input
                    id={`${id}-pay`}
                    type="url"
                    inputMode="url"
                    placeholder="https://"
                    value={draft.payUrl}
                    onChange={(e) => setDraft({ ...draft, payUrl: e.target.value })}
                    className={cn(field, "min-h-11")}
                  />
                </div>
                {/* Closed at first: most pages need only their services and pay link looked at. */}
                <Accordion type="single" collapsible className="rounded-pw-10 border border-pw-line">
                  <AccordionItem value="edit">
                    <AccordionTrigger className="cursor-pointer px-3 py-3 font-bold text-pw-ink">Change The Words And Parts</AccordionTrigger>
                    <AccordionContent className="flex flex-col gap-4 px-3 pb-3">
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor={`${id}-headline`} className="text-sm font-bold text-pw-ink">
                          Headline
                        </label>
                        <input id={`${id}-headline`} value={draft.headline} onChange={(e) => setDraft({ ...draft, headline: e.target.value })} className={cn(field, "min-h-11")} />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor={`${id}-intro`} className="text-sm font-bold text-pw-ink">
                          Opening
                        </label>
                        <textarea id={`${id}-intro`} rows={2} value={draft.intro} onChange={(e) => setDraft({ ...draft, intro: e.target.value })} className={field} />
                      </div>
                      {SECTION_KINDS.map((kind) => (
                        <div key={kind} className="flex flex-col gap-1.5">
                          <label htmlFor={`${id}-${kind}`} className="text-sm font-bold text-pw-ink">
                            {SECTION_HEADINGS[kind]}
                          </label>
                          <textarea
                            id={`${id}-${kind}`}
                            rows={3}
                            value={draft.sections[kind]}
                            onChange={(e) => setDraft({ ...draft, sections: { ...draft.sections, [kind]: e.target.value } })}
                            className={field}
                          />
                        </div>
                      ))}
                      {state && state.sources.length > 0 && (
                        <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
                          <legend className="mb-1.5 p-0 text-sm font-bold text-pw-ink">Parts Of The Page</legend>
                          <p className="m-0 mb-1 text-sm text-pw-ink2">Only you see where each part came from. Switch off any you do not want to send.</p>
                          {state.sources.map((b) => (
                            <label key={b.key} className="flex min-h-11 cursor-pointer items-start gap-3 border-t border-pw-line py-2.5 first-of-type:border-t-0">
                              <Switch
                                checked={!draft.hidden.includes(b.key)}
                                onCheckedChange={(on) => setDraft({ ...draft, hidden: on ? draft.hidden.filter((k) => k !== b.key) : [...draft.hidden, b.key] })}
                                aria-label={b.name}
                                className="mt-0.5 flex-none"
                              />
                              <span className="min-w-0 text-sm">
                                <span className="block font-semibold text-pw-ink">{b.name}</span>
                                {b.sources.map((s) => (
                                  <span key={s} className="mt-0.5 block break-words text-pw-ink2">
                                    {s}
                                  </span>
                                ))}
                              </span>
                            </label>
                          ))}
                        </fieldset>
                      )}
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </SidePanel>
              <SidePanel
                title="Follow-Up Email"
                open={open === "email"}
                onOpenChange={(on) => setOpen(on ? "email" : null)}
                trigger={
                  <button type="button" className={secondaryAction}>
                    {draft.email ? "Read The Email" : "Add An Email"}
                  </button>
                }
                footer={
                  (error || draft.email) && (
                    <>
                      {problem}
                      {draft.email && saveButton(saveAndClose, "Save The Email")}
                    </>
                  )
                }
              >
                <FollowUpEmail
                  to={f.email?.to ?? null}
                  email={draft.email}
                  live={live}
                  busy={busy === null ? null : busy === "email" ? "email" : "other"}
                  onChange={(email) => setDraft({ ...draft, email })}
                  // What the rep changed is saved first: the email is written from it, and the answer refills the form.
                  onWrite={async () => (await save()) && call("email", `${base}/email`, "POST")}
                />
              </SidePanel>
              {unsaved && saveButton(save)}
            </div>
            {!open && problem}
            {!live && (
              <button type="button" onClick={approve} disabled={busy !== null} className={cn(primaryAction, "self-start")}>
                {busy === "publish" ? "Approving…" : draft.email ? "Approve And Open My Email" : "Make The Link Live"}
              </button>
            )}
          </>
        )}
        {(!f || !draft) && problem}
      </div>
    </Panel>
  );
}
