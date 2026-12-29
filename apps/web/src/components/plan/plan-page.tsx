"use client";

import { type Charge, filledMonthly, monthlyOf, type OptionKey, type PageLook, amountsText, type SectionKind, totalOf } from "@prepwon/domain";
import { useState } from "react";
import { AcceptForm } from "@/components/accept-form";
import { AgencyBar } from "@/components/plan/agency";
import { CapacityPicture } from "@/components/plan/capacity";
import { Choose } from "@/components/plan/choose";
import { Compare } from "@/components/plan/compare";
import { Gap } from "@/components/plan/gap";
import { InThisPlan } from "@/components/plan/in-this-plan";
import { Keeps } from "@/components/plan/keeps";
import { LeftOut } from "@/components/plan/left-out";
import { Band, H, usd } from "@/components/plan/parts";
import { People } from "@/components/plan/people";
import { Proof } from "@/components/plan/proof";
import { Steps } from "@/components/plan/steps";
import { TwoWays } from "@/components/plan/two-ways";
import { TryIt } from "@/components/plan/try-it";
import { Waiting } from "@/components/plan/waiting";
import CountUp from "@/components/react-bits/count-up";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Slider } from "@/components/ui/slider";
import type { ProspectPage } from "@/lib/follow-up";

const Goal = ({ quote }: { quote: string }) => (
  <blockquote className="mt-6 mb-0 border-l-4 border-hot pl-4">
    <p className="m-0 text-lg font-semibold break-words">“{quote}”</p>
    <footer className="text-brand-soft">You, on our call</footer>
  </blockquote>
);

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
  const beside = capacity || plain || page.lines.length > 0;
  // More than two lines of their words go under both columns, not into one of them.
  const longGoal = goal && goal.quote.length > 90;
  const people_ = people?.length ? people : null;
  const chosen = page.second ? (option === "second" ? page.second.lines : option ? page.lines : []) : page.lines.filter((l) => on.includes(l.serviceId));
  const pickedName = page.second ? option && page.second.names[option === "second" ? 1 : 0] : page.picked;
  const chosenPrice = amountsText({ price: totalOf(chosen), monthly: monthlyOf(chosen) }, "");

  // A few words about what comes next stand beside the form; steps and longer words go above it.
  const next = words("next");
  const nextBeside = !steps?.length && (next?.length ?? 0) <= 100;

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
          <div className={`mt-7 grid gap-8 md:mt-9 md:items-center md:gap-12 ${beside ? "md:grid-cols-2" : ""}`}>
            <div className="min-w-0">
              <h1 className="m-0 text-[2.7rem] leading-[1.02] font-extrabold tracking-tight text-balance break-words md:text-[2.9rem] lg:text-[3.6rem]">{page.headline}</h1>
              {page.intro && <p className={`mt-6 mb-0 text-lg text-brand-soft ${beside ? "max-w-[32rem]" : ""}`}>{page.intro}</p>}
              {goal && !longGoal && <Goal quote={goal.quote} />}
            </div>
            {capacity && <CapacityPicture capacity={capacity} filled={monthly === null ? 0 : filled} />}
            {plain && (
              <p className="m-0 text-xl">
                <strong className="block text-8xl leading-none font-extrabold tracking-tight text-hot tabular-nums md:text-9xl">{Math.round(plain.share * 100)}%</strong>
                <span className="mt-3 block">{plain.what}</span>
              </p>
            )}
            {!capacity && !plain && page.lines.length > 0 && <InThisPlan lines={page.lines} second={page.second} />}
          </div>
          {goal && longGoal && <Goal quote={goal.quote} />}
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
          <Gap leak={leak} example={example} capacity={capacity ?? undefined} words={words("gap")} />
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
          <LeftOut items={leftOut} />
        </Band>
      )}

      {proof && (
        <Band>
          <H>A Business Like Yours</H>
          <Proof proof={proof} />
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
              <p className="mt-4 mb-0 text-xl whitespace-pre-line">{words("plan")}</p>
            </>
          )}
        </Band>
      )}

      {keeps && keeps.length > 0 && (
        <Band className={chooseTint ? "" : tint}>
          <H>What You Keep</H>
          <Keeps items={keeps} />
        </Band>
      )}

      {questions && questions.length > 0 && (
        <Band>
          <H>What You May Be Wondering</H>
          <p className="mt-3 mb-6 text-lg text-muted-foreground">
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
        </Band>
      )}

      <section id="accept" className="bg-brand px-5 py-10 text-primary-foreground sm:px-8 md:py-14">
        <div className="mx-auto max-w-5xl">
          {!nextBeside && (
            <>
              <H>When You Say Yes</H>
              {steps?.length ? <Steps steps={steps} /> : <p className="mt-4 mb-0 text-xl whitespace-pre-line text-brand-soft">{next}</p>}
            </>
          )}
          <div className={`grid gap-6 md:items-center md:gap-12 ${nextBeside ? "" : "mt-8"} ${nextBeside || page.lines.length > 0 ? "md:grid-cols-[1fr_1.4fr]" : ""}`}>
            {(nextBeside || page.lines.length > 0) && (
              <div className="min-w-0">
                {nextBeside && <H>When You Say Yes</H>}
                {nextBeside && next && <p className="mt-4 mb-0 text-lg whitespace-pre-line text-brand-soft">{next}</p>}
                {page.lines.length > 0 && (
                  <p className={`mb-0 text-lg break-words ${nextBeside ? "mt-4" : "mt-0"}`}>
                    {pickedName && <span className="block font-semibold">{pickedName}</span>}
                    {chosenPrice && <strong className="block text-3xl font-bold tabular-nums md:text-4xl">{chosenPrice}</strong>}
                    {chosen.map((l) => l.name).join(", ") || (page.second ? "Pick one of the two ways to start above." : "Nothing chosen yet")}
                  </p>
                )}
              </div>
            )}
            <AcceptForm action={action} acceptedName={acceptedName} payUrl={payUrl} charge={charge} serviceIds={page.second ? undefined : page.lines.length ? on : undefined} option={page.second ? option : undefined} />
          </div>
        </div>
      </section>
    </main>
  );
}
