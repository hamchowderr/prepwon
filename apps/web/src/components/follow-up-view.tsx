import { amountsText, lineText, runningText } from "@prepwon/domain";
import { TrialTerms } from "@/components/plan/trial-terms";
import type { ProspectPage } from "@/lib/follow-up";

/** A follow-up page saved before pages had parts (`page.blocks`): its words and its prices. */
export function FollowUpView({ page, children }: { page: ProspectPage; children?: React.ReactNode }) {
  return (
    <article className="flex flex-col gap-5">
      <header className="flex flex-col gap-3">
        <p className="m-0 text-sm text-pw-ink2">
          For {page.to.name} · {page.to.company}
        </p>
        <h1 className="m-0 font-serif text-[2.25rem] leading-[1.1] font-medium break-words text-pw-ink sm:text-[2.75rem]">{page.headline}</h1>
        {page.intro && <p className="m-0 text-[1.0625rem] text-pw-ink2">{page.intro}</p>}
      </header>
      {page.sections.map((s) => (
        <section key={s.kind} className="rounded-[14px] bg-pw-surface p-5">
          <h2 className="m-0 text-base font-extrabold text-pw-ink">{s.heading}</h2>
          <p className="m-0 mt-2 text-[0.9375rem] whitespace-pre-line text-pw-ink2">{s.body}</p>
        </section>
      ))}
      {page.lines.length > 0 && (
        <section className="rounded-[14px] bg-pw-surface p-5" aria-labelledby="investment">
          <h2 id="investment" className="m-0 text-base font-extrabold text-pw-ink">
            Investment
          </h2>
          <ul className="m-0 mt-2 list-none p-0">
            {page.lines.map((l) => (
              <li key={l.serviceId} className="flex items-baseline justify-between gap-4 border-t border-pw-line py-2.5 first:border-t-0">
                <span className="min-w-0 text-[0.9375rem] text-pw-ink">
                  {l.name}
                  {l.trial && <TrialTerms line={l} className="text-sm text-pw-ink2" />}
                  {runningText(l) && <span className="block text-sm text-pw-ink2">{runningText(l)}</span>}
                </span>
                <span className="flex-none text-[0.9375rem] text-pw-ink2 tabular-nums">{lineText(l, "Price On Request")}</span>
              </li>
            ))}
          </ul>
          {(page.total !== null || page.monthly !== undefined) && (
            <p className="m-0 flex items-baseline justify-between gap-4 border-t border-pw-line pt-3 font-bold text-pw-ink">
              <span>Total</span>
              <span className="tabular-nums">{amountsText({ price: page.total, monthly: page.monthly }, "")}</span>
            </p>
          )}
        </section>
      )}
      {children}
    </article>
  );
}
