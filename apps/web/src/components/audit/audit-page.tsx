"use client";

import {
  AUDIT_LABELS,
  AUDIT_STAGE_NAMES,
  AUDIT_STAGES,
  type AuditCalls,
  type AuditFinding,
  type AuditLabel,
  type AuditPage as Page,
  type AuditStage,
  amountsText,
  type PageLook,
  periodText,
  wonBack,
} from "@prepwon/domain";
import { CalendarCheck, type LucideIcon, MousePointerClick, PhoneCall, Search } from "lucide-react";
import { useState } from "react";
import { AgencyBar } from "@/components/plan/agency";
import { Squares, squares } from "@/components/plan/capacity";
import { fromAudit, Scales } from "@/components/plan/compare";
import { Band, H, usd } from "@/components/plan/parts";
import { Weeks } from "@/components/plan/weeks";
import { Slider } from "@/components/ui/slider";
import { fixCovers, stageNote } from "@/lib/audit";
import { cn } from "@/lib/utils";

const STAGE_ICON: Record<AuditStage, LucideIcon> = { find: Search, reach: MousePointerClick, answer: PhoneCall, book: CalendarCheck };

const LABEL_LOOK: Record<AuditLabel, string> = {
  confirmed: "border-brand bg-brand text-primary-foreground",
  assumed: "border-dashed border-foreground bg-white text-foreground",
  ask: "border-hot bg-hot text-hot-ink",
};
const LABEL_MEANS: Record<AuditLabel, string> = {
  confirmed: "We saw it on a page, or it came from you.",
  assumed: "It is likely from what we saw, but nobody has checked it with you.",
  ask: "Only you can answer it.",
};

function Label({ label }: { label: AuditLabel }) {
  return <span className={cn("inline-block flex-none rounded-full border-2 px-3 py-0.5 text-sm font-bold whitespace-nowrap", LABEL_LOOK[label])}>{AUDIT_LABELS[label]}</span>;
}

const link = "font-semibold text-brand-text underline underline-offset-4";

function Source({ source }: { source: AuditFinding["source"] }) {
  return (
    <p className="m-0 text-muted-foreground [overflow-wrap:anywhere]">
      Source:{" "}
      {source.url ? (
        <a href={source.url} target="_blank" rel="noreferrer noopener" className={link}>
          {source.name}
        </a>
      ) : (
        source.name
      )}
    </p>
  );
}

function Cost({ cost }: { cost: NonNullable<AuditFinding["cost"]> }) {
  return (
    <div className="mt-2 rounded-2xl bg-tint p-5">
      <p className="m-0">
        <strong className="block text-3xl leading-tight font-extrabold tracking-tight text-brand-text tabular-nums md:text-4xl">{cost.text}</strong>
        of work a month at stake, before your costs
      </p>
      <p className="mt-3 mb-0 font-semibold tabular-nums">{cost.sum}</p>
      <dl className="mt-3 mb-0 grid gap-2 border-t border-border pt-3">
        {cost.factors.map((f) => (
          <div key={f.name} className="grid gap-x-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <dt className="font-semibold">
              {f.name}: {f.text}
            </dt>
            <dd className="m-0 text-muted-foreground [overflow-wrap:anywhere]">
              {f.source ? (
                <a href={f.source} target="_blank" rel="noreferrer noopener" className="underline underline-offset-4">
                  {f.note}
                </a>
              ) : (
                f.note
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Finding({ f }: { f: AuditFinding }) {
  return (
    <li className="grid content-start gap-2 border-t-2 border-border py-6 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap-reverse items-start justify-between gap-x-4 gap-y-2">
        <h3 className="m-0 min-w-0 basis-64 grow text-xl leading-snug font-bold">{f.title}</h3>
        <Label label={f.label} />
      </div>
      {f.detail && <p className="m-0 text-lg [overflow-wrap:anywhere]">{f.detail}</p>}
      {f.quote && f.quote !== f.detail && <blockquote className="m-0 border-l-4 border-border pl-4 text-muted-foreground [overflow-wrap:anywhere]">“{f.quote}”</blockquote>}
      <Source source={f.source} />
      {f.cost && <Cost cost={f.cost} />}
      {f.needs && <p className="m-0 font-semibold">{f.needs}</p>}
    </li>
  );
}

/** Something that was checked and is only worth knowing: smaller than a leak. */
function Checked({ f }: { f: AuditFinding }) {
  return (
    <li className="grid min-w-0 content-start gap-1.5 rounded-2xl border-2 border-border p-5">
      <span>
        <Label label={f.label} />
      </span>
      <h3 className="m-0 mt-1 text-lg leading-snug font-bold">{f.title}</h3>
      {f.detail && <p className="m-0 [overflow-wrap:anywhere]">{f.detail}</p>}
      {f.quote && f.quote !== f.detail && <p className="m-0 text-muted-foreground [overflow-wrap:anywhere]">“{f.quote}”</p>}
      <Source source={f.source} />
    </li>
  );
}

/** Every call in their log, the missed ones outlined and filled as the slider wins them back. */
function CallsPicture({ calls, won }: { calls: AuditCalls; won: number }) {
  const { total, missed, period } = calls;
  const { each } = squares({ room: total, empty: missed });
  return (
    <figure className="m-0">
      <Squares room={total} empty={missed} filled={won} label={`${total} calls in ${periodText(period)}, ${missed} of them missed`} />
      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-brand-soft">
        <span className="font-semibold text-primary-foreground">
          {missed} of {total} calls in {periodText(period)} got no call back
        </span>
        {each > 1 && <span>Each square is {each}</span>}
      </figcaption>
    </figure>
  );
}

/** Win back some of the missed calls, and see what that is worth with its sum. */
function WinBack({ calls, won, setWon }: { calls: AuditCalls; won: number; setWon: (n: number) => void }) {
  const cost = wonBack(calls, won);
  if (!cost) return null;
  return (
    <div className="mt-8 grid gap-5 rounded-3xl bg-white p-6 text-foreground md:grid-cols-[1.1fr_1fr] md:items-center md:gap-12 md:px-8 md:py-6">
      <div>
        <p id="win-back" className="m-0 text-xl font-bold">
          Win back {won} of the {calls.missed} missed {calls.missed === 1 ? "call" : "calls"}
        </p>
        <Slider
          aria-labelledby="win-back"
          value={[won]}
          onValueChange={([v]) => setWon(v!)}
          min={1}
          max={Math.max(2, calls.missed)}
          disabled={calls.missed === 1}
          step={1}
          className="mt-6 [&_[data-slot=slider-thumb]]:size-8 [&_[data-slot=slider-track]]:h-3"
        />
      </div>
      <div className="min-w-0 md:text-right">
        <strong className={cn("block font-extrabold tracking-tight text-brand-text tabular-nums", cost.low === cost.high ? "text-5xl" : "text-3xl lg:text-4xl")}>{cost.text}</strong>
        <span className="block">more work a month, before your costs</span>
        <span className="block text-sm text-muted-foreground tabular-nums">{cost.sum}. Arithmetic, not a promise.</span>
      </div>
    </div>
  );
}

/** Needs something: a leak, or an answer only the owner has. */
const open = (f: AuditFinding) => f.leak || f.label === "ask";

/**
 * The lead leak audit an owner gets: each step from first contact to booked
 * job, what was found there with its source, what nobody could check, and one
 * first fix with its price.
 */
export function AuditPage({ page, look = null }: { page: Page; look?: PageLook | null }) {
  const stages = AUDIT_STAGES.map((stage) => ({ stage, name: AUDIT_STAGE_NAMES[stage], findings: page.findings.filter((f) => f.stage === stage) }));
  const shown = stages.filter((s) => s.findings.length > 0);
  const costs = page.findings.filter((f) => f.cost).length;
  const { calls, compare, fix, fee } = page;
  const [won, setWon] = useState(() => (calls ? Math.max(1, Math.round(calls.missed * 0.3)) : 0));
  const covers = fixCovers(page, won);
  // Tinted and plain bands take turns, whichever of them are there.
  const first = compare.length ? 1 : 0;
  const tint = (i: number) => (i % 2 ? "" : "bg-tint [&_.bg-tint]:bg-white");
  return (
    <main id="main">
      <header className="bg-brand px-5 pt-5 pb-10 text-primary-foreground sm:px-8 md:pb-12">
        <div className="mx-auto max-w-5xl">
          <AgencyBar name={page.from} look={look} />
          <div className={cn("mt-7 grid gap-8 md:mt-9 md:items-center md:gap-12", calls ? "md:grid-cols-2" : "max-w-4xl")}>
            <div className="min-w-0">
              <h1 className="m-0 text-[2.7rem] leading-[1.02] font-extrabold tracking-tight text-balance break-words md:text-[3.6rem]">Where {page.to.company} Can Lose Enquiries</h1>
              <p className="mt-6 mb-0 max-w-[32rem] text-lg text-brand-soft">What we checked from the first time someone looks for you to a booked job, what we found and what to fix first.</p>
            </div>
            {calls && <CallsPicture calls={calls} won={calls.worth ? won : 0} />}
          </div>
          {calls && <WinBack calls={calls} won={won} setWon={setWon} />}
        </div>
      </header>

      <Band>
        <H>From First Look To Booked Job</H>
        <ol className="mt-7 mb-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-4">
          {stages.map((s) => {
            const Icon = STAGE_ICON[s.stage];
            const leaks = s.findings.some((f) => f.leak);
            const card = cn("flex h-full flex-col rounded-2xl border-2 p-4 text-foreground no-underline md:p-5", leaks ? "border-dashed border-hot" : "border-border");
            const inside = (
              <>
                <span className={cn("mb-3 grid size-11 place-items-center rounded-full", leaks ? "bg-hot text-hot-ink" : "bg-brand text-primary-foreground")}>
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <strong className="block text-lg leading-tight">{s.name}</strong>
                <span className="mt-1 block text-muted-foreground">{stageNote(s.findings)}</span>
              </>
            );
            return (
              <li key={s.stage}>
                {s.findings.length ? (
                  <a href={`#${s.stage}`} className={card}>
                    {inside}
                  </a>
                ) : (
                  <div className={card}>{inside}</div>
                )}
              </li>
            );
          })}
        </ol>
        <dl className="mt-8 mb-0 grid gap-5 md:grid-cols-3 md:gap-10">
          {(Object.keys(AUDIT_LABELS) as AuditLabel[]).map((l) => (
            <div key={l}>
              <dt>
                <Label label={l} />
              </dt>
              <dd className="mt-2 mb-0 ml-0 text-muted-foreground">{LABEL_MEANS[l]}</dd>
            </div>
          ))}
        </dl>
        {costs > 1 && <p className="mt-6 mb-0 text-muted-foreground">One enquiry can be lost in more than one place, so the amounts below overlap and do not add up to one total.</p>}
      </Band>

      {compare.length > 0 && (
        <Band className={tint(0)}>
          <section aria-label="How You Compare" className={compare.length > 1 ? undefined : "grid grid-cols-1 gap-x-12 md:grid-cols-2"}>
            <H>How You Compare</H>
            <Scales rows={compare.map(fromAudit)} />
          </section>
        </Band>
      )}

      {shown.map((s, i) => (
        <Band key={s.stage} id={s.stage} className={tint(first + i)}>
          <section aria-label={s.name} className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_1.7fr] md:gap-12">
            <H>{s.name}</H>
            <div className="grid min-w-0 grid-cols-1 gap-6">
              <ul className="m-0 min-w-0 list-none p-0 empty:hidden">
                {s.findings.filter(open).map((f) => (
                  <Finding key={f.id} f={f} />
                ))}
              </ul>
              <ul className="m-0 grid min-w-0 list-none grid-cols-1 gap-3 p-0 empty:hidden sm:grid-cols-2">
                {s.findings
                  .filter((f) => !open(f))
                  .map((f) => (
                    <Checked key={f.id} f={f} />
                  ))}
              </ul>
            </div>
          </section>
        </Band>
      ))}

      {page.notChecked.length > 0 && (
        <Band className={tint(first + shown.length)}>
          <section aria-label="What We Could Not Check" className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_1.7fr] md:gap-12">
            <div>
              <H>What We Could Not Check</H>
              <p className="mt-4 mb-0 text-lg text-muted-foreground">These may be fine or may not. We do not know yet.</p>
            </div>
            <dl className="m-0 grid min-w-0 grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
              {page.notChecked.map((n) => (
                <div key={n.name} className="min-w-0 border-t-2 border-border pt-3">
                  <dt className="font-bold">{n.name}</dt>
                  <dd className="mt-0.5 mb-0 ml-0 text-muted-foreground [overflow-wrap:anywhere]">{n.looked}</dd>
                </div>
              ))}
            </dl>
          </section>
        </Band>
      )}

      {(fix || fee) && (
        <section aria-label="Fix This First" className="bg-brand px-5 py-10 text-primary-foreground sm:px-8 md:py-14">
          <div className="mx-auto grid max-w-5xl gap-8 md:grid-cols-[1.25fr_1fr] md:items-center md:gap-12">
            {fix && (
              <div className="min-w-0">
                <H>Fix This First</H>
                {fix.leak && <p className="mt-5 mb-0 text-lg text-brand-soft">{fix.leak.title}</p>}
                <p className="mt-1 mb-0 text-2xl font-bold break-words">{fix.name}</p>
                {fix.does && <p className="mt-2 mb-0 text-lg text-brand-soft">{fix.does}</p>}
                <p className="mt-5 mb-0 text-5xl font-extrabold tracking-tight break-words text-hot tabular-nums">{amountsText(fix, "")}</p>
              </div>
            )}
            <div className="grid min-w-0 gap-5 text-lg">
              {covers && (
                <div className="rounded-3xl bg-white p-6 text-foreground">
                  <p className="m-0" aria-live="polite">
                    {covers.lead} <strong className="text-brand-text">{covers.when}</strong>.
                  </p>
                  {covers.weeks && <Weeks first={covers.weeks.first} last={covers.weeks.last} />}
                  <p className="mt-3 mb-0 text-sm text-muted-foreground">Before your costs. This is arithmetic, not a promise.</p>
                </div>
              )}
              {fee && (
                <p className="m-0">
                  This audit costs {usd(fee.amount)}. Go ahead with the build within {fee.days} {fee.days === 1 ? "day" : "days"} and it comes off the price.
                </p>
              )}
              {look?.contactEmail && (
                <a href={`mailto:${look.contactEmail}`} className="inline-flex min-h-12 items-center justify-center justify-self-start rounded-lg bg-hot px-6 font-bold text-hot-ink no-underline [overflow-wrap:anywhere]">
                  Talk To {look.contactName ?? page.from}
                </a>
              )}
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
