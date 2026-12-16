import { cn } from "@/lib/utils";
import type { Industry } from "./industries";
import { IndustryPicker, PerIndustry } from "./picker";

const LABEL = "font-mono text-[11px] tracking-[.08em] text-[#6b2f22]";
const FACT_CLASSES = ["bf1", "bf2", "bf3", "bf4"];
const LINE_WIDTHS = ["92%", "78%", "85%", "60%"];

function PageLines() {
  return (
    <>
      {LINE_WIDTHS.map((width) => (
        <i key={width} className="block h-[7px] rounded-[4px] bg-[rgba(30,32,51,.12)]" style={{ width }} />
      ))}
    </>
  );
}

/** Their website, being read: the quote that gives the leak away lights up. */
function SiteRead({ ind }: { ind: Industry }) {
  return (
    <div className="pn flex flex-col gap-[16px] self-stretch p-[20px]">
      <div className="flex items-center gap-[8px]">
        <i className="h-[8px] w-[8px] rounded-full bg-[rgba(241,236,246,.2)]" />
        <i className="h-[8px] w-[8px] rounded-full bg-[rgba(241,236,246,.2)]" />
        <span className="ml-[6px] font-mono text-[11.5px] text-[#9a96aa]">{ind.domain}</span>
      </div>
      <div className="relative flex flex-1 flex-col gap-[12px] overflow-hidden rounded-[10px] bg-[#fbf6ee] p-[18px]">
        <div className="flex justify-between">
          <b className="font-serif text-[17px] font-medium text-[#1e2033]">{ind.brief.page}</b>
          <i className="h-[9px] w-[60px] rounded-[4px] bg-[rgba(30,32,51,.12)]" />
        </div>
        <PageLines />
        <p className="qt m-0 rounded-[4px] p-[6px_8px] text-[13px] leading-[1.45] text-[#1e2033]">
          &ldquo;{ind.brief.quote}&rdquo;
        </p>
        <PageLines />
        <i
          aria-hidden="true"
          className="scan pointer-events-none absolute right-0 left-0 h-[60px] bg-[linear-gradient(180deg,transparent,rgba(242,184,154,.28),transparent)]"
        />
      </div>
      <p className="m-0 text-[14px] leading-[1.6] text-[#9a96aa]">
        Prepwon reads their website, reviews and listings, and checks them against what usually goes wrong in
        their industry. What it can&apos;t find becomes a question for the call.
      </p>
    </div>
  );
}

/** The pre-call brief the rep gets. */
function BriefSheet({ ind }: { ind: Industry }) {
  const b = ind.brief;
  return (
    <article
      aria-label="Sample pre-call brief"
      className="flex flex-col gap-[20px] rounded-[14px] bg-[#fbf6ee] p-[34px_36px] text-[#1e2033] [box-shadow:0_50px_120px_-50px_rgba(0,0,0,.8),0_0_0_1px_rgba(255,255,255,.06)] max-[760px]:p-[24px_20px]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-[12px] [border-bottom:1px_solid_#1e2033] pb-[14px]">
        <b className="font-serif text-[30px] font-normal tracking-[-0.03em]">{ind.company}</b>
        <span className="font-mono text-[12px] text-[#5e5c6e]">{b.header}</span>
      </div>
      <div>
        <span className={LABEL}>KNOWN BEFORE THE CALL</span>
        <dl className="m-[8px_0_0] grid grid-cols-[1fr_auto] gap-x-[16px] gap-y-[8px] text-[14.5px] leading-[1.45]">
          {b.known.map((k, i) => (
            <div key={k.fact} className="contents">
              <dt className={cn(FACT_CLASSES[i], "m-0")}>{k.fact}</dt>
              <dd className={cn(FACT_CLASSES[i], "m-0 text-right font-mono text-[12px] text-[#5e5c6e]")}>
                {k.source}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div>
        <span className={LABEL}>LIKELY LEAK · CONFIRM ON THE CALL</span>
        <p className="bf5 m-[6px_0_10px] font-serif text-[23px] leading-[1.3] tracking-[-0.02em]">{b.leak}</p>
        <p className="bf5 m-0 [border-left:2px_solid_#f2b89a] pl-[12px] text-[14px] leading-[1.55] text-[#4a4858]">
          &ldquo;{b.quote}&rdquo; <span className="font-mono text-[12px] text-[#5e5c6e]">{b.leakSource}</span>
        </p>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-[24px]">
        <div>
          <span className={LABEL}>NOT FOUND · ASK ON THE CALL</span>
          <ol className="m-[8px_0_0] flex flex-col gap-[6px] pl-[18px] text-[14.5px] leading-[1.5]">
            {b.ask.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ol>
        </div>
        <div>
          <span className={LABEL}>BEST FITS FROM YOUR SERVICES</span>
          <div className="mt-[8px] flex flex-col gap-[10px] text-[14.5px]">
            {b.fits.map((fit, i) => (
              <div key={fit.name}>
                <div className="flex justify-between">
                  <span>{fit.name}</span>
                  <span className="font-mono text-[13px]">{fit.score}</span>
                </div>
                <div className="mt-[5px] h-[4px] rounded-[2px] bg-[#e4dfd3]">
                  <i
                    className="fb block h-[4px] rounded-[2px] bg-[#3b426d] [transform-origin:left]"
                    style={{ width: `${fit.score}%`, animationDelay: `${i * 0.15}s` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}

export function Brief() {
  return (
    <section className="p-[60px_0_140px]">
      <div className="w flex flex-col gap-[56px]">
        <h2 className="h2 max-w-[1040px]">
          Know their business before you say hello.
          <br />
          <span>What&apos;s missing becomes your questions.</span>
        </h2>
        <IndustryPicker label="See a brief for:" />
        <PerIndustry>
          {(ind) => (
            <div className="grid items-stretch gap-[32px] lg:grid-cols-[1fr_2fr]">
              <SiteRead ind={ind} />
              <div className="min-w-0">
                <BriefSheet ind={ind} />
              </div>
            </div>
          )}
        </PerIndustry>
        <p className="ml m-[-24px_0_0] text-[11px]">Sample brief for a sample business</p>
      </div>
    </section>
  );
}
