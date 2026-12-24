import { AUDIT_LABELS, AUDIT_STAGE_NAMES, AUDIT_STAGES, type AuditFinding, type AuditLabel, type AuditPage as Page, amountsText, type PageLook } from "@prepwon/domain";
import { AgencyBar } from "@/components/plan/agency";
import { Band, H, usd } from "@/components/plan/parts";
import { stageNote } from "@/lib/audit";
import { cn } from "@/lib/utils";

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
    <li className="grid gap-2 border-t-2 border-border py-6 first:border-t-0 first:pt-0 last:pb-0">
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

/**
 * The lead leak audit an owner gets: each step from first contact to booked
 * job, what was found there with its source, what nobody could check, and one
 * first fix with its price.
 */
export function AuditPage({ page, look = null }: { page: Page; look?: PageLook | null }) {
  const stages = AUDIT_STAGES.map((stage) => ({ stage, name: AUDIT_STAGE_NAMES[stage], findings: page.findings.filter((f) => f.stage === stage) }));
  const shown = stages.filter((s) => s.findings.length > 0);
  const costs = page.findings.filter((f) => f.cost).length;
  const { fix, fee } = page;
  return (
    <main id="main">
      <header className="bg-brand px-5 pt-5 pb-10 text-primary-foreground sm:px-8 md:pb-12">
        <div className="mx-auto max-w-5xl">
          <AgencyBar name={page.from} look={look} />
          <h1 className="mt-7 mb-0 max-w-4xl text-[2.7rem] leading-[1.02] font-extrabold tracking-tight text-balance break-words md:mt-9 md:text-[3.6rem]">Where {page.to.company} Can Lose Enquiries</h1>
          <p className="mt-6 mb-0 max-w-[40rem] text-lg text-brand-soft">What we checked from the first time someone looks for you to a booked job, what we found and what to fix first.</p>
          <ol className="mt-8 mb-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-4">
            {stages.map((s, i) => (
              <li key={s.stage} className="rounded-2xl bg-white p-4 text-foreground md:p-5">
                <span className="font-bold text-brand-text">{i + 1}</span>
                <strong className="block text-lg leading-tight">{s.name}</strong>
                <span className="mt-1 block text-muted-foreground">{stageNote(s.findings)}</span>
              </li>
            ))}
          </ol>
        </div>
      </header>

      <Band className="py-8 md:py-10">
        <dl className="m-0 grid gap-5 md:grid-cols-3 md:gap-10">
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

      {shown.map((s, i) => (
        <Band key={s.stage} className={i % 2 ? "" : "bg-tint [&_.bg-tint]:bg-white"}>
          <section aria-label={s.name} className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_1.7fr] md:gap-12">
            <H>{s.name}</H>
            <ul className="m-0 min-w-0 list-none p-0">
              {s.findings.map((f) => (
                <Finding key={f.id} f={f} />
              ))}
            </ul>
          </section>
        </Band>
      ))}

      {page.notChecked.length > 0 && (
        <Band className={shown.length % 2 ? "" : "bg-tint"}>
          <section aria-label="What We Could Not Check" className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_1.7fr] md:gap-12">
            <div>
              <H>What We Could Not Check</H>
              <p className="mt-4 mb-0 text-lg text-muted-foreground">These may be fine or may not. We do not know yet.</p>
            </div>
            <dl className="m-0 min-w-0">
              {page.notChecked.map((n) => (
                <div key={n.name} className="border-t-2 border-border py-4 first:border-t-0 first:pt-0 last:pb-0">
                  <dt className="text-xl font-bold">{n.name}</dt>
                  <dd className="mt-1 mb-0 ml-0 text-muted-foreground [overflow-wrap:anywhere]">{n.looked}</dd>
                </div>
              ))}
            </dl>
          </section>
        </Band>
      )}

      {(fix || fee) && (
        <section aria-label="Fix This First" className="bg-brand px-5 py-10 text-primary-foreground sm:px-8 md:py-14">
          <div className="mx-auto grid max-w-5xl gap-8 md:grid-cols-[1.25fr_1fr] md:items-end md:gap-12">
            {fix && (
              <div className="min-w-0">
                <H>Fix This First</H>
                {fix.leak && <p className="mt-5 mb-0 text-lg text-brand-soft">{fix.leak.title}</p>}
                <p className="mt-1 mb-0 text-2xl font-bold break-words">{fix.name}</p>
                {fix.does && <p className="mt-2 mb-0 text-lg text-brand-soft">{fix.does}</p>}
                <p className="mt-5 mb-0 text-5xl font-extrabold tracking-tight break-words text-hot tabular-nums">{amountsText(fix, "")}</p>
              </div>
            )}
            <div className="grid gap-5 text-lg">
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
