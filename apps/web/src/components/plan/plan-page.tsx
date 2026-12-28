"use client";

import { type Charge, filledMonthly, monthlyOf, type OptionKey, type PageLook, amountsText, type SectionKind, totalOf } from "@prepwon/domain";
import { UserRound } from "lucide-react";
import { useState } from "react";
import { AcceptForm } from "@/components/accept-form";
import { AgencyBar } from "@/components/plan/agency";
import { CapacityPicture } from "@/components/plan/capacity";
import { Choose } from "@/components/plan/choose";
import { Compare } from "@/components/plan/compare";
import { Band, H, usd } from "@/components/plan/parts";
import { People } from "@/components/plan/people";
import { TwoWays } from "@/components/plan/two-ways";
import { TryIt } from "@/components/plan/try-it";
import { Waiting } from "@/components/plan/waiting";
import CountUp from "@/components/react-bits/count-up";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Slider } from "@/components/ui/slider";
import type { ProspectPage } from "@/lib/follow-up";

/** The most figures that can still be counted at a glance. */
const FIGURES = 48;

/**
 * The page a prospect gets after the call, in the order an owner thinks: what
 * they want, what is in the way, what that costs, how they compare, what a customer would get, what changes, what was left
 * out, the price, what they keep, their questions and what happens after yes. A part the call
 * gave nothing for is not there.
 */
export function PlanPage({ page, look = null, action, acceptedName, payUrl, charge }: { page: ProspectPage; look?: PageLook | null; action: string; acceptedName: string | null; payUrl: string | null; charge?: Charge | null }) {
  const { goal, capacity = null, leak, example, waiting, compare, tryIt, people, leftOut, proof, keeps, questions, steps } = page.blocks ?? {};
  const words = (kind: SectionKind) => page.sections.find((s) => s.kind === kind)?.body ?? null;
  const [filled, setFilled] = useState(() => (capacity?.empty ? Math.max(1, Math.round(capacity.empty * 0.3)) : 0));
  const [on, setOn] = useState(() => page.lines.map((l) => l.serviceId));

  // With two ways to start they pick one of them whole, instead of parts.
  const [option, setOption] = useState<OptionKey | null>(null);

  const monthly = capacity && capacity.empty > 0 ? filledMonthly(capacity, filled) : null;
  const unit = capacity?.unit;
  // Without their room, the first screen shows the one number they did give.
  const plain = !capacity && leak ? leak : null;
  const people_ = people?.length ? people : null;
  const chosen = page.second ? (option === "second" ? page.second.lines : option ? page.lines : []) : page.lines.filter((l) => on.includes(l.serviceId));
  const pickedName = page.second ? option && page.second.names[option === "second" ? 1 : 0] : page.picked;
  const chosenPrice = amountsText({ price: totalOf(chosen), monthly: monthlyOf(chosen) }, "");

  const gapBand = Boolean(leak || example || words("gap"));
  // Two tinted bands never touch, whichever of them are there.
  const tint = "bg-tint";
  const tryTint = people_ ? "" : tint;
  const compareTint = (tryIt?.length ? tryTint : people_) ? "" : tint;
  const before = leftOut?.length || proof ? "" : people_ ? tint : tryIt?.length ? tryTint : compare?.length ? compareTint : "";
  const chooseTint = before ? "" : tint;

  return (
    <main id="main">
      <header className="bg-brand px-5 pt-5 pb-10 text-primary-foreground sm:px-8 md:pb-12">
        <div className="mx-auto max-w-5xl">
          <AgencyBar name={page.from} look={look} />
          <div className={`mt-7 grid gap-8 md:mt-9 md:items-center md:gap-12 ${capacity || plain ? "md:grid-cols-2" : "max-w-3xl"}`}>
            <div className="min-w-0">
              <h1 className="m-0 text-[2.7rem] leading-[1.02] font-extrabold tracking-tight text-balance break-words md:text-[3.6rem]">{page.headline}</h1>
              {page.intro && <p className="mt-6 mb-0 max-w-[32rem] text-lg text-brand-soft">{page.intro}</p>}
              {goal && (
                <blockquote className="mt-6 mb-0 border-l-4 border-hot pl-4">
                  <p className="m-0 text-lg font-semibold">“{goal.quote}”</p>
                  <footer className="text-brand-soft">You, on our call</footer>
                </blockquote>
              )}
            </div>
            {capacity && <CapacityPicture capacity={capacity} filled={monthly === null ? 0 : filled} />}
            {plain && (
              <p className="m-0 text-xl">
                <strong className="block text-8xl leading-none font-extrabold tracking-tight text-hot tabular-nums md:text-9xl">{Math.round(plain.share * 100)}%</strong>
                <span className="mt-3 block">{plain.what}</span>
              </p>
            )}
          </div>
          {capacity && monthly !== null && (
            <div className="mt-8 grid gap-5 rounded-3xl bg-white p-6 text-foreground md:grid-cols-[1.3fr_1fr] md:items-center md:gap-12 md:px-8 md:py-6">
              <div>
                <p id="fill" className="m-0 text-xl font-bold">
                  Fill {filled} of the {capacity.empty} empty {capacity.empty === 1 ? unit!.one : unit!.many}
                </p>
                <Slider
                  aria-labelledby="fill"
                  value={[filled]}
                  onValueChange={([v]) => setFilled(v!)}
                  min={1}
                  max={Math.max(2, capacity.empty)}
                  disabled={capacity.empty === 1}
                  step={1}
                  className="mt-6 [&_[data-slot=slider-thumb]]:size-8 [&_[data-slot=slider-track]]:h-3"
                />
              </div>
              <div className="md:text-right">
                <strong className="block text-5xl font-extrabold tracking-tight text-brand-text tabular-nums">
                  <CountUp from={monthly} to={monthly} duration={0.35} separator="," prefix="$" />
                </strong>
                <span className="text-muted-foreground">
                  more in work a month, at your {usd(capacity.worth!)} for each {unit!.one}
                </span>
              </div>
            </div>
          )}
        </div>
      </header>

      {gapBand && (
        <Band>
          <div className={`grid gap-x-12 gap-y-5 md:items-start ${leak ? "md:grid-cols-2" : ""}`}>
            <H>What Is In The Way</H>
            {leak && (
              <blockquote className="m-0 border-0 p-0">
                <p className="m-0 text-xl leading-snug font-semibold md:text-2xl">“{leak.quote}”</p>
                <footer className="mt-1.5 text-muted-foreground">You, on our call</footer>
              </blockquote>
            )}
          </div>
          {words("gap") && <p className="mt-5 mb-0 max-w-3xl text-lg whitespace-pre-line">{words("gap")}</p>}
          {example && (
            <blockquote className="mt-6 mb-0 max-w-3xl border-l-4 border-hot pl-4">
              <p className="m-0 text-lg font-semibold break-words">“{example.quote}”</p>
              <footer className="text-muted-foreground">You, telling us about one time it happened</footer>
            </blockquote>
          )}
          {leak?.count && leak.count <= FIGURES && capacity ? (
            <div className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-2">
              <figure className="m-0">
                <div aria-hidden="true" className="grid grid-cols-8 gap-1.5">
                  {Array.from({ length: leak.count }, (_, i) => (
                    <UserRound key={i} className="h-auto w-full max-w-11 fill-brand text-brand-text" strokeWidth={1.75} />
                  ))}
                </div>
                <figcaption className="mt-4 text-lg">
                  <strong>About {leak.count} a week</strong> {leak.what}.
                </figcaption>
              </figure>
              {capacity.empty > 0 && capacity.empty <= FIGURES && (
                <figure className="m-0">
                  <div aria-hidden="true" className="grid grid-cols-8 gap-1.5">
                    {Array.from({ length: capacity.empty }, (_, i) => (
                      <span key={i} className="aspect-square w-full max-w-11 rounded-lg border-3 border-dashed border-hot" />
                    ))}
                  </div>
                  <figcaption className="mt-4 text-lg">
                    <strong>
                      {capacity.empty} {capacity.empty === 1 ? unit!.one : unit!.many} a week
                    </strong>{" "}
                    {capacity.empty === 1 ? "sits" : "sit"} empty.
                  </figcaption>
                </figure>
              )}
            </div>
          ) : leak && capacity ? (
            <p className="mt-5 mb-0 text-lg">
              <strong>{leak.count ? `About ${leak.count} a week` : `${Math.round(leak.share * 100)}%`}</strong> {leak.what}.
            </p>
          ) : null}
        </Band>
      )}

      {waiting && (
        <Band className={gapBand ? "pt-0 md:pt-0" : ""}>
          <Waiting waiting={waiting} />
        </Band>
      )}

      {compare && compare.length > 0 && (
        // Two white bands in a row read as one: the second adds no space of its own above.
        <Band className={compareTint || (gapBand || waiting ? "pt-0 md:pt-0" : "")}>
          <H>How You Compare</H>
          <Compare rows={compare} />
        </Band>
      )}

      {tryIt && tryIt.length > 0 && (
        <Band className={tryTint || ((compare?.length ? !compareTint : gapBand || waiting) ? "pt-0 md:pt-0" : "")}>
          <TryIt demos={tryIt} business={page.to.company} />
        </Band>
      )}

      {people_ && (
        <Band className={tint}>
          <People people={people_} capacity={capacity} filled={monthly === null ? 0 : filled} />
        </Band>
      )}

      {leftOut && leftOut.length > 0 && (
        <Band>
          <H>What We Left Out</H>
          <div className={`mt-6 grid gap-6 md:gap-10 ${["", "max-w-xl", "md:grid-cols-2", "md:grid-cols-3"][leftOut.length]}`}>
            {leftOut.map((x) => (
              <div key={x.name}>
                <h3 className="m-0 text-xl font-bold">{x.name}</h3>
                <p className="mt-1 mb-0 text-muted-foreground">{x.why}</p>
              </div>
            ))}
          </div>
        </Band>
      )}

      {proof && (
        <Band>
          <H>A Business Like Yours</H>
          <figure className="mt-6 mb-0 ml-0 grid gap-4 md:grid-cols-2 md:items-center md:gap-12">
            <p className="m-0 text-3xl leading-tight font-extrabold tracking-tight break-words text-brand-text md:text-4xl">{proof.result}</p>
            <div className="min-w-0 text-lg">
              <strong className="block break-words">{proof.business}</strong>
              <p className="mt-1 mb-0 break-words text-muted-foreground">{proof.did}</p>
              <figcaption className="mt-3">
                {proof.own ? "Our own work. " : `Published by ${proof.publisher}. This was not our work. `}
                {proof.url && (
                  <a href={proof.url} target="_blank" rel="noreferrer noopener" className="font-semibold text-brand-text underline underline-offset-4">
                    Read The Case Study
                  </a>
                )}
              </figcaption>
            </div>
          </figure>
        </Band>
      )}

      {(page.lines.length > 0 || words("plan")) && (
        <Band className={chooseTint}>
          {page.second ? (
            <TwoWays lines={page.lines} second={page.second} intro={words("plan")} picked={option} onPick={setOption} />
          ) : page.lines.length > 0 ? (
            <Choose lines={page.lines} on={on} setOn={setOn} intro={words("plan")} capacity={capacity} filled={filled} done={acceptedName !== null} />
          ) : (
            <>
              <H>What We Will Build</H>
              <p className="mt-4 mb-0 max-w-3xl text-lg whitespace-pre-line">{words("plan")}</p>
            </>
          )}
        </Band>
      )}

      {keeps && keeps.length > 0 && (
        <Band className={chooseTint ? "" : tint}>
          <H>What You Keep</H>
          <dl className={`mt-6 mb-0 grid gap-x-12 gap-y-6 ${keeps.length > 1 ? "md:grid-cols-2" : "max-w-xl"}`}>
            {keeps.map((k) => (
              <div key={k.question} className="min-w-0">
                <dt className="text-xl font-bold">{k.question}</dt>
                <dd className="mt-1 mb-0 ml-0 break-words whitespace-pre-line text-muted-foreground">{k.answer}</dd>
              </div>
            ))}
          </dl>
        </Band>
      )}

      {questions && questions.length > 0 && (
        <Band>
          <div className="grid gap-6 md:grid-cols-[1fr_1.7fr] md:gap-12">
            <div>
              <H>What You May Be Wondering</H>
              <p className="mt-4 mb-0 text-lg text-muted-foreground">
                Something else on your mind? Ask{" "}
                {look?.contactEmail ? (
                  <a href={`mailto:${look.contactEmail}`} className="font-semibold text-brand-text underline underline-offset-4">
                    {look.contactName ?? look.contactEmail}
                  </a>
                ) : (
                  (look?.contactName ?? page.from)
                )}{" "}
                before you decide.
              </p>
            </div>
            <Accordion type="single" collapsible defaultValue="0" className="border-t-2">
              {questions.map((q, i) => (
                <AccordionItem key={q.question} value={String(i)} className="border-b-2 last:border-b-2">
                  <AccordionTrigger className="py-4 text-xl font-bold hover:no-underline">{q.question}</AccordionTrigger>
                  <AccordionContent className="text-lg whitespace-pre-line text-muted-foreground">
                    {q.answer ?? "We did not have a full answer for this on the call. We will bring you one before anything is built."}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </Band>
      )}

      <section id="accept" className="bg-brand px-5 py-10 text-primary-foreground sm:px-8 md:py-14">
        <div className="mx-auto grid max-w-5xl gap-8 md:grid-cols-[1.25fr_1fr] md:gap-12">
          <div className="min-w-0">
            <H>When You Say Yes</H>
            {steps && steps.length > 0 ? (
              <ol className="mt-6 mb-0 grid list-none gap-5 p-0 text-lg">
                {steps.map((s) => (
                  <li key={s.title}>
                    <strong className="block text-xl">{s.title}</strong>
                    <span className="text-brand-soft">
                      {s.when && <span className="font-semibold text-primary-foreground">{s.when.charAt(0).toUpperCase() + s.when.slice(1)}. </span>}
                      {s.detail}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              words("next") && <p className="mt-6 mb-0 text-lg whitespace-pre-line text-brand-soft">{words("next")}</p>
            )}
          </div>
          <div className="self-start">
            {page.lines.length > 0 && (
              <p className="mt-0 mb-4 text-lg">
                {pickedName && <span className="block font-semibold">{pickedName}</span>}
                {chosenPrice && <strong className="block text-3xl font-bold tabular-nums">{chosenPrice}</strong>}
                {chosen.map((l) => l.name).join(", ") || (page.second ? "Pick one of the two ways to start above." : "Nothing chosen yet")}
              </p>
            )}
            <AcceptForm action={action} acceptedName={acceptedName} payUrl={payUrl} charge={charge} serviceIds={page.second ? undefined : page.lines.length ? on : undefined} option={page.second ? option : undefined} />
          </div>
        </div>
      </section>
    </main>
  );
}
