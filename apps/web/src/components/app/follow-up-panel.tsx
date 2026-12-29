"use client";

import { BLOCK_NAMES, type BlockKey, exampleSource, payUrlOn, type PriceLine, type PricedService, chargeText, SECTION_HEADINGS, SECTION_KINDS, type SectionKind } from "@prepwon/domain";
import { useId, useState } from "react";
import { Chip, Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { type Email, FollowUpEmail, mailtoHref } from "@/components/app/follow-up-email";
import { LocalTime } from "@/components/app/local-time";
import { OptionName, pickedFrom, PriceList, ServicePicker } from "@/components/app/follow-up-services";
import { SidePanel } from "@/components/app/side-panel";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Switch } from "@/components/ui/switch";
import type { FollowUp, RepFollowUp } from "@/lib/follow-up";
import { cn } from "@/lib/utils";

const field =
  "w-full rounded-pw-8 border border-pw-ink3 bg-pw-surface px-3.5 py-2.5 text-base text-pw-ink outline-none focus-visible:border-pw-accent";

type Draft = { headline: string; intro: string; sections: Record<SectionKind, string>; serviceIds: string[]; trialIds: string[]; payUrl: string; hidden: BlockKey[]; addExample: boolean; email: Email | null; second: { names: [string, string]; serviceIds: string[]; trialIds: string[]; payUrl: string } | null };

const trialIds = (lines: PriceLine[]) => lines.flatMap((l) => (l.trial ? [l.serviceId] : []));

function toDraft(f: FollowUp): Draft {
  const sections = Object.fromEntries(SECTION_KINDS.map((k) => [k, f.page.sections.find((s) => s.kind === k)?.body ?? ""])) as Record<SectionKind, string>;
  return {
    headline: f.page.headline,
    intro: f.page.intro,
    sections,
    serviceIds: f.page.lines.map((l) => l.serviceId),
    trialIds: trialIds(f.page.lines),
    second: f.page.second ? { names: f.page.second.names, serviceIds: f.page.second.lines.map((l) => l.serviceId), trialIds: trialIds(f.page.second.lines), payUrl: f.page.second.payUrl ?? "" } : null,
    payUrl: f.pay?.source === "rep" ? f.pay.url : "",
    hidden: f.page.hidden ?? [],
    addExample: f.page.addExample ?? false,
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

/** The page's parts to switch on and off. The example is always one of them; a published one is off until the rep adds it. */
const parts = ({ sources, example }: RepFollowUp): (RepFollowUp["sources"][number] & { added?: boolean })[] =>
  example
    ? [...sources.filter((b) => b.key !== "proof"), { key: "proof", name: BLOCK_NAMES.proof, sources: [`${example.business}: ${example.result}`, exampleSource(example)], added: !example.own }]
    : sources;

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
      second: draft.second && { ...draft.second, payUrl: draft.second.payUrl.trim() },
      hidden: draft.hidden,
      addExample: draft.addExample,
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
  const status = !f ? null : f.paidAt ? <Chip tone="good">Paid</Chip> : f.acceptedAt ? <Chip tone="good">Accepted</Chip> : f.opens > 0 ? <Chip tone="good">Opened</Chip> : f.status === "published" ? <Chip tone="accent">Link Live</Chip> : <Chip>Draft</Chip>;
  const live = f?.status === "published";
  const payable = !!f?.acceptedAt && !!payUrlOn(f.pay, f.page);
  const unsaved = !!f && !!draft && JSON.stringify(draft) !== JSON.stringify(toDraft(f));
  const setSecond = (change: Partial<NonNullable<Draft["second"]>>) => setDraft((d) => d && d.second && { ...d, second: { ...d.second, ...change } });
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
                  Accepted by {f.acceptedName} on <LocalTime iso={f.acceptedAt} />
                  {f.page.picked && `: ${f.page.picked}`}.{" "}
                  {f.paidAt ? (
                    <>
                      Paid on <LocalTime iso={f.paidAt} />.
                    </>
                  ) : (
                    payable && (f.pay?.source === "stripe" ? "Not paid yet. Prepwon checks Stripe each morning." : "Not paid yet.")
                  )}{" "}
                  {payable && (
                    <button type="button" onClick={() => call("paid", `${base}/${f.paidAt ? "unpaid" : "paid"}`, "POST")} disabled={busy !== null} className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-pw-ink underline underline-offset-4 disabled:cursor-default">
                      {busy === "paid" ? "Saving…" : f.paidAt ? "Mark As Not Paid" : "Mark As Paid"}
                    </button>
                  )}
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
              {draft.second && <p className="m-0 mt-1 text-sm font-semibold text-pw-ink2">{draft.second.names[0]}</p>}
              <PriceList services={pickedFrom(services, draft)} />
              {draft.second && (
                <>
                  <p className="m-0 mt-2 text-sm font-semibold text-pw-ink2">{draft.second.names[1]}</p>
                  <PriceList services={pickedFrom(services, draft.second)} />
                </>
              )}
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
                {draft.second && (
                  <OptionName id={`${id}-first`} label="First Way To Start" value={draft.second.names[0]} onChange={(first) => setSecond({ names: [first, draft.second!.names[1]] })} />
                )}
                <ServicePicker legend="Services And Prices" services={services} value={draft} onChange={(picked) => setDraft({ ...draft, ...picked })} />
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
                {draft.second ? (
                  <section aria-label="Second Way To Start" className="flex flex-col gap-4 rounded-pw-10 border border-pw-line p-4">
                    <OptionName id={`${id}-second`} label="Second Way To Start" value={draft.second.names[1]} onChange={(second) => setSecond({ names: [draft.second!.names[0], second] })} />
                    <ServicePicker legend="Services And Prices" services={services} value={draft.second} onChange={setSecond} />
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor={`${id}-pay-second`} className="text-sm font-bold text-pw-ink">
                        Pay Link For This One (Optional)
                      </label>
                      <input
                        id={`${id}-pay-second`}
                        type="url"
                        inputMode="url"
                        placeholder="https://"
                        value={draft.second.payUrl}
                        onChange={(e) => setSecond({ payUrl: e.target.value })}
                        className={cn(field, "min-h-11")}
                      />
                      {state?.stripe === "connected" && <p className="m-0 text-sm text-pw-ink2">Left empty, Prepwon makes a Stripe pay link for the one they pick.</p>}
                    </div>
                    <button type="button" className={cn(secondaryAction, "self-start")} onClick={() => setDraft({ ...draft, second: null })}>
                      Remove The Second Way
                    </button>
                  </section>
                ) : (
                  !f.acceptedAt &&
                  f.page.blocks &&
                  services.length > 1 && (
                    <button type="button" className={cn(secondaryAction, "self-start")} onClick={() => setDraft({ ...draft, second: { names: ["Start Small", "Full Plan"], serviceIds: [], trialIds: [], payUrl: "" } })}>
                      Add A Second Way To Start
                    </button>
                  )
                )}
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
                      {state && (state.sources.length > 0 || state.example) && (
                        <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
                          <legend className="mb-1.5 p-0 text-sm font-bold text-pw-ink">Parts Of The Page</legend>
                          <p className="m-0 mb-1 text-sm text-pw-ink2">Only you see where each part came from. Switch off any you do not want to send.</p>
                          {parts(state).map((b) => (
                            <label key={b.key} className="flex min-h-11 cursor-pointer items-start gap-3 border-t border-pw-line py-2.5 first-of-type:border-t-0">
                              <Switch
                                checked={!draft.hidden.includes(b.key) && (!b.added || draft.addExample)}
                                onCheckedChange={(on) => setDraft({ ...draft, ...(b.added && { addExample: on }), hidden: on ? draft.hidden.filter((k) => k !== b.key) : [...draft.hidden, b.key] })}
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
