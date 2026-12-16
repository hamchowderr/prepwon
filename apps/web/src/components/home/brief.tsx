import { BriefcaseBusiness, Globe, Layers, Star, Tag } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Industry } from "./industries";
import { IndustryPicker, PerIndustry } from "./picker";

const LABEL = "font-mono text-[11px] tracking-[.08em] text-[#6b2f22]";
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

/** Seconds each source stays on screen; the loop is FRAMES × STEP long (see .src-* in globals.css). */
const STEP = 3.2;
const delay = (i: number) => ({ animationDelay: `${i * STEP}s` });

function Browser({ ind, path, children }: { ind: Industry; path: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[10px] [border:1px_solid_rgba(241,236,246,.10)]">
      <div className="flex items-center gap-[6px] bg-[rgba(241,236,246,.05)] p-[8px_12px]">
        <i className="h-[7px] w-[7px] rounded-full bg-[rgba(241,236,246,.2)]" />
        <i className="h-[7px] w-[7px] rounded-full bg-[rgba(241,236,246,.2)]" />
        <span className="ml-[6px] min-w-0 font-mono text-[11px] [overflow-wrap:anywhere] text-[#9a96aa]">
          {ind.domain}
          {path}
        </span>
      </div>
      <div className="flex flex-col gap-[10px] bg-[#fbf6ee] p-[16px]">{children}</div>
    </div>
  );
}

const MARK = "m-0 rounded-[4px] bg-[rgba(242,184,154,.5)] p-[6px_8px] text-[13px] leading-[1.45] text-[#1e2033]";

type Frame = { title: string; Icon: typeof Globe; view: React.ReactNode; found: string };

function frames(ind: Industry): Frame[] {
  const b = ind.brief;
  return [
    {
      title: "Their Website",
      Icon: Globe,
      view: (
        <Browser ind={ind} path={b.leakSource}>
          <b className="font-serif text-[17px] font-medium text-[#1e2033]">{b.page}</b>
          <PageLines />
          <p className={MARK}>&ldquo;{b.quote}&rdquo;</p>
        </Browser>
      ),
      found: b.known[0]!.fact,
    },
    {
      title: "Their Prices",
      Icon: Tag,
      view: (
        <Browser ind={ind} path={b.known[1]!.source}>
          <b className="font-serif text-[17px] font-medium text-[#1e2033]">Prices</b>
          {["70%", "56%"].map((w) => (
            <div key={w} className="flex items-center justify-between gap-[12px] p-[0_8px]">
              <i className="block h-[7px] rounded-[4px] bg-[rgba(30,32,51,.12)]" style={{ width: w }} />
              <i className="block h-[7px] w-[34px] rounded-[4px] bg-[rgba(30,32,51,.12)]" />
            </div>
          ))}
          <p className={cn(MARK, "flex flex-wrap justify-between gap-x-[12px]")}>
            <span>{b.priceRow.item}</span>
            <b className="font-semibold">{b.priceRow.price}</b>
          </p>
          {["62%", "48%"].map((w) => (
            <div key={w} className="flex items-center justify-between gap-[12px] p-[0_8px]">
              <i className="block h-[7px] rounded-[4px] bg-[rgba(30,32,51,.12)]" style={{ width: w }} />
              <i className="block h-[7px] w-[34px] rounded-[4px] bg-[rgba(30,32,51,.12)]" />
            </div>
          ))}
        </Browser>
      ),
      found: b.known[1]!.fact,
    },
    {
      title: "Their Reviews",
      Icon: Star,
      view: (
        <div className="flex flex-col gap-[10px] rounded-[10px] [border:1px_solid_rgba(241,236,246,.10)] bg-[rgba(241,236,246,.04)] p-[16px]">
          <div className="flex items-center gap-[3px] text-[#fdcc5c]">
            {[0, 1, 2, 3].map((n) => (
              <Star key={n} size={14} fill="currentColor" strokeWidth={0} />
            ))}
            <Star size={14} strokeWidth={1.5} />
            <span className="ml-[8px] font-mono text-[11px] text-[#9a96aa]">Google Reviews</span>
          </div>
          <p className="m-0 text-[14px] leading-[1.55] text-[#f3efe7]">&ldquo;{b.review}&rdquo;</p>
        </div>
      ),
      found: b.known[2]!.fact,
    },
    {
      title: `${ind.label} Industry Data`,
      Icon: Layers,
      view: (
        <ul className="m-0 flex list-none flex-col gap-[6px] p-0">
          {ind.patterns.map((p) => (
            <li
              key={p.problem}
              className={cn(
                "rounded-[8px] p-[9px_12px] text-[13.5px] [border:1px_solid_rgba(241,236,246,.10)]",
                p.found ? "bg-[rgba(242,184,154,.12)] text-[#f3efe7] [border-color:rgba(242,184,154,.5)]" : "text-[#9a96aa]",
              )}
            >
              {p.problem}
            </li>
          ))}
        </ul>
      ),
      found: b.known[3]!.fact,
    },
    {
      title: "Your Services",
      Icon: BriefcaseBusiness,
      view: (
        <div className="flex flex-col gap-[8px]">
          <p className="m-0 text-[13px] leading-[1.5] text-[#9a96aa]">
            Matched against the likely problem and the gaps it found:
          </p>
          {b.fits.map((fit, i) => (
            <div
              key={fit.name}
              className={cn(
                "rounded-[8px] p-[9px_12px] [border:1px_solid_rgba(241,236,246,.10)]",
                i === 0 && "bg-[rgba(242,184,154,.12)] [border-color:rgba(242,184,154,.5)]",
              )}
            >
              <div className="flex flex-wrap justify-between gap-x-[10px] text-[14px] text-[#f3efe7]">
                <span>{fit.name}</span>
                <span className="font-mono text-[12.5px] text-[#9a96aa]">{fit.score}</span>
              </div>
              <span className="text-[12.5px] leading-[1.45] text-[#9a96aa]">{fit.why}</span>
            </div>
          ))}
        </div>
      ),
      found: `Best fit: ${b.fits[0]!.name}`,
    },
  ];
}

/** Where the report's findings come from: each source in turn, synced with the report row it fills. */
function SiteRead({ ind }: { ind: Industry }) {
  const list = frames(ind);
  return (
    <div className="pn flex flex-col gap-[16px] self-start p-[20px] lg:sticky lg:top-[110px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-[12px] gap-y-[4px]">
        <span className="ml text-[11px]">Where prepwon Looks</span>
        <span className="min-w-0 font-mono text-[11.5px] [overflow-wrap:anywhere] text-[#9a96aa]">{ind.company}</span>
      </div>
      <div className="flex gap-[6px]" aria-hidden="true">
        {list.map((f, i) => (
          <span key={f.title} className="h-[3px] flex-1 overflow-hidden rounded-[2px] bg-[rgba(241,236,246,.12)]">
            <i className="src-bar block h-full origin-left bg-[#f2b89a]" style={delay(i)} />
          </span>
        ))}
      </div>
      <div className="grid flex-1">
        {list.map((f, i) => (
          <div
            key={f.title}
            data-src-frame
            className={cn("src-f flex flex-col gap-[14px] [grid-area:1/1]", i > 0 && "opacity-0")}
            style={delay(i)}
          >
            <div className="flex items-center gap-[10px]">
              <span className="grid h-[30px] w-[30px] place-items-center rounded-[8px] bg-[rgba(242,184,154,.12)] text-[#f2b89a]">
                <f.Icon size={16} strokeWidth={1.75} />
              </span>
              <b className="text-[15px] font-semibold text-[#f3efe7]">{f.title}</b>
              <span className="ml-auto font-mono text-[11px] text-[#9a96aa]">
                {i + 1} / {list.length}
              </span>
            </div>
            {f.view}
            <p className="m-0 [border-left:2px_solid_#f2b89a] pl-[12px] text-[14px] leading-[1.55] text-[#f3efe7]">
              {f.found}
            </p>
          </div>
        ))}
      </div>
      <p className="m-0 text-[14px] leading-[1.6] text-[#9a96aa]">What it can&apos;t find becomes a question for the call.</p>
    </div>
  );
}

/** The pre-call report the rep gets. */
function BriefSheet({ ind }: { ind: Industry }) {
  const b = ind.brief;
  return (
    <article
      aria-label="Sample pre-call report"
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
              <dt className="src-hl m-0 rounded-[4px] px-[4px]" style={delay(i)}>
                {k.fact}
              </dt>
              <dd className="src-hl m-0 rounded-[4px] px-[4px] text-right font-mono text-[12px] text-[#5e5c6e]" style={delay(i)}>
                {k.source}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div>
        <span className={LABEL}>LIKELY PROBLEM · CONFIRM ON THE CALL</span>
        <p className="m-[6px_0_10px] font-serif text-[23px] leading-[1.3] tracking-[-0.02em]">{b.leak}</p>
        <p className="m-0 [border-left:2px_solid_#f2b89a] pl-[12px] text-[14px] leading-[1.55] text-[#4a4858]">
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
        <div className="src-hl -m-[6px] rounded-[8px] p-[6px]" style={delay(4)}>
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
    <section id="report" className="scroll-mt-[90px] p-[60px_0_140px]">
      <div className="w flex flex-col gap-[56px]">
        <h2 className="h2 max-w-[1040px]">
          Know Their Business Before You Say Hello.
          <br />
          <span>What&apos;s Missing Becomes Your Questions.</span>
        </h2>
        <p className="m-0 max-w-[720px] text-[18px] leading-[1.6] text-[#9a96aa]">
          Most builders open the prospect&apos;s website, Google listing and reviews by hand before each call. prepwon
          does that homework as soon as the call is booked, and turns what it can&apos;t find into questions.
        </p>
        <IndustryPicker label="See a report for:" />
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
      </div>
    </section>
  );
}
