import { CircleCheck } from "@/components/site/check";
import { cn } from "@/lib/utils";
import type { Industry } from "./industries";
import { IndustryPicker, PerIndustry } from "./picker";

export const PANEL =
  "rounded-[18px] [border:1px_solid_rgba(241,236,246,.10)] bg-[#16172a] p-[24px] [box-shadow:0_40px_100px_-40px_rgba(0,0,0,.8),inset_0_1px_0_rgba(255,255,255,.04)]";

export function LogoTile({ src, alt, size }: { src: string; alt: string; size: 18 | 20 }) {
  return (
    <span
      className={cn(
        "inline-flex flex-none items-center justify-center bg-[#fffefa]",
        size === 20 ? "h-[36px] w-[36px] rounded-[9px]" : "h-[30px] w-[30px] rounded-[8px]",
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={size} height={size} className="flex-none object-contain" />
    </span>
  );
}

export function Booking({ ind }: { ind: Industry }) {
  const [before, at, after] = ind.booking.slots;
  return (
    <div className={PANEL}>
      <span className="ml block text-[11px]">Google Calendar · {ind.booking.day}</span>
      <div className="mt-[16px] grid grid-cols-[52px_minmax(0,1fr)] gap-x-[14px] gap-y-0 text-[13px] text-[#9a96aa]">
        <span className="p-[10px_0] font-mono">{before}</span>
        <span className="[border-top:1px_solid_rgba(241,236,246,.10)]" />
        <span className="p-[10px_0] font-mono">{at}</span>
        <div className="[border-top:1px_solid_rgba(241,236,246,.10)] p-[8px_0]">
          <div className="rounded-[8px] [border-left:3px_solid_#f2b89a] bg-[rgba(242,184,154,.12)] p-[12px_14px] text-[#f3efe7]">
            <b className="text-[15px] font-semibold">Discovery Call · {ind.person}</b>
            <br />
            <span className="text-[13px] [overflow-wrap:anywhere] text-[#9a96aa]">
              {ind.company} · {ind.domain} · {ind.platform}
            </span>
          </div>
        </div>
        <span className="p-[10px_0] font-mono">{after}</span>
        <span className="[border-top:1px_solid_rgba(241,236,246,.10)]" />
      </div>
      <p className="m-[14px_0_0] text-[13px] text-[#f2b89a]">
        prepwon started researching the moment this was booked.
      </p>
    </div>
  );
}

export function BriefReady({ ind }: { ind: Industry }) {
  const b = ind.briefReady;
  return (
    <div className={PANEL}>
      <div className="flex items-start gap-[12px]">
        <LogoTile src="/logos/slack.svg" alt="Slack" size={20} />
        <div className="flex flex-col gap-[8px] text-[14px]">
          <span>
            <b className="font-bold">prepwon</b>{" "}
            <span className="font-mono text-[11px] text-[#9a96aa]">{b.time}</span>
          </span>
          <span className="text-[#f3efe7]">
            Pre-call report ready for <b>{ind.company}</b>, {b.when}.
          </span>
          <div className="[border-left:3px_solid_#f2b89a] p-[4px_0_4px_12px] leading-[1.5] text-[#9a96aa]">
            {b.leak}
            <br />
            {b.askFirst}
          </div>
          <span className="text-[#f2b89a]">Open the report →</span>
        </div>
      </div>
    </div>
  );
}

export function LiveNumbers({ ind }: { ind: Industry }) {
  return (
    <div className={PANEL}>
      <div className="flex flex-col-reverse items-start gap-[8px] sm:flex-row sm:items-center sm:justify-between sm:gap-[12px]">
        <span className="flex items-center gap-[8px] text-[13px] whitespace-nowrap">
          <i className="h-[8px] w-[8px] rounded-full bg-[#e5484d]" />
          <span className="font-mono">14:32</span> {ind.person}
        </span>
        <span className="ml text-[10.5px]">Your Screen</span>
      </div>
      <div className="mt-[16px] grid grid-cols-1 gap-[6px] sm:grid-cols-3 sm:gap-[8px]">
        {ind.live.metrics.map((m, i) => {
          const weak = i === 1;
          return (
            <div
              key={m.label}
              className={cn(
                "flex min-w-0 items-center justify-between rounded-[10px] p-[10px_14px] sm:block sm:p-[10px]",
                weak
                  ? "[border:1px_solid_rgba(253,204,92,.5)] bg-[rgba(253,204,92,.08)]"
                  : "[border:1px_solid_rgba(241,236,246,.10)]",
              )}
            >
              <span className={cn("ml text-[10px]", weak && "text-[#fdcc5c]")}>{m.label}</span>
              <div className="font-serif text-[20px] sm:text-[22px]">{m.value}</div>
            </div>
          );
        })}
      </div>
      <div className="mt-[12px] rounded-[12px] bg-[linear-gradient(160deg,#343b66,#232849)] p-[16px]">
        <span className="ml text-[10.5px] text-[#fdcc5c]">Ask Next</span>
        <p className="m-[6px_0_0] font-serif text-[21px] leading-[1.25]">&ldquo;{ind.live.ask}&rdquo;</p>
      </div>
    </div>
  );
}

export function TheirScreen({ ind }: { ind: Industry }) {
  return (
    <div className={PANEL}>
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-[#9a96aa]">Your notetaker · camera</span>
        <span className="ml text-[10.5px]">What {ind.firstName} sees</span>
      </div>
      <div className="mt-[16px] flex flex-col gap-[8px] rounded-[12px] bg-[#fbf6ee] p-[22px] text-[#1e2033]">
        <span className="text-[13px] text-[#5e5c6e]">{ind.company}, as you told us</span>
        <span className="font-serif text-[28px] leading-[1.15] tracking-[-0.02em]">{ind.gap.math}</span>
        <span className="text-[14px] text-[#4a4858]">{ind.gap.meaning}</span>
        <span className="mt-[6px] text-[13px] text-[#5e5c6e]">
          No offers. No prices. Just {ind.firstName}&apos;s own numbers.
        </span>
      </div>
    </div>
  );
}

export function CrmNote({ ind }: { ind: Industry }) {
  const n = ind.crmNote;
  const rows: [string, string][] = [
    ["Goal", n.goal],
    ["Weakest", n.weakest],
    ["Best offer", n.bestOffer],
  ];
  return (
    <div className={PANEL}>
      <div className="flex flex-wrap items-center gap-x-[10px] gap-y-[4px]">
        <LogoTile src="/logos/hubspot.svg" alt="HubSpot" size={18} />
        <span className="text-[14px]">
          <b className="font-semibold">{ind.person}</b>{" "}
          <span className="text-[#9a96aa]">· note added {n.time}</span>
        </span>
      </div>
      <dl className="m-[16px_0_0] grid grid-cols-[110px_1fr] gap-x-[14px] gap-y-[10px] text-[14px]">
        {rows.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-[#9a96aa]">{term}</dt>
            <dd className="m-0">{value}</dd>
          </div>
        ))}
        <dt className="text-[#9a96aa]">Next step</dt>
        <dd className="m-0 text-[#f2b89a]">{n.nextStep}</dd>
      </dl>
    </div>
  );
}

function FollowUp({ ind }: { ind: Industry }) {
  const f = ind.followUp;
  return (
    <div className={PANEL}>
      <div className="flex items-center justify-between gap-[8px]">
        <span className="text-[13px] text-[#9a96aa]">Follow-up draft · ready {f.ready}</span>
        <span className="ml text-[10.5px]">You Review, You Send</span>
      </div>
      <div className="mt-[14px] grid grid-cols-[64px_1fr] gap-x-[12px] gap-y-[8px] [border-bottom:1px_solid_rgba(241,236,246,.10)] pb-[12px] text-[13.5px]">
        <span className="text-[#9a96aa]">To</span>
        <span>{ind.person}</span>
        <span className="text-[#9a96aa]">Subject</span>
        <span>{f.subject}</span>
      </div>
      <p className="m-[14px_0_0] text-[14px] leading-[1.6] text-[#f3efe7]">{f.body}</p>
      <div className="mt-[14px] flex flex-wrap items-center justify-between gap-x-[12px] gap-y-[6px] rounded-[12px] [border:1px_solid_rgba(241,236,246,.10)] p-[12px_14px]">
        <span className="text-[13.5px]">
          <b className="font-semibold">Proposal</b> · {f.offer}
          <br />
          <span className="text-[12.5px] text-[#9a96aa]">Priced from your playbook</span>
        </span>
        <span className="font-serif text-[22px] whitespace-nowrap text-[#f2b89a]">{f.price}</span>
      </div>
    </div>
  );
}

const STAGES = ["Booked", "Discovery", "Proposal", "Won"];

function Won({ ind }: { ind: Industry }) {
  return (
    <div className={PANEL}>
      <div className="flex flex-wrap items-center gap-x-[10px] gap-y-[4px]">
        <LogoTile src="/logos/hubspot.svg" alt="HubSpot" size={18} />
        <span className="text-[14px]">
          <b className="font-semibold">{ind.company}</b> <span className="text-[#9a96aa]">· Deal</span>
        </span>
        <span className="ml-auto font-serif text-[22px] whitespace-nowrap">{ind.won.dealValue}</span>
      </div>
      <div className="mt-[16px] flex gap-[6px]">
        {STAGES.map((stage) => (
          <span
            key={stage}
            className={cn(
              "flex-1 rounded-[8px] p-[8px_0] text-center text-[12px]",
              stage === "Won"
                ? "bg-[#f2b89a] font-bold text-[#1e2033]"
                : "bg-[rgba(242,184,154,.12)] text-[#f3efe7]",
            )}
          >
            {stage}
          </span>
        ))}
      </div>
      <p className="ml m-[18px_0_8px] text-[10.5px]">What Closed It</p>
      <ul className="m-0 flex list-none flex-col gap-[8px] p-0 text-[13.5px]">
        {ind.won.closedBy.map((item) => (
          <li key={item} className="flex gap-[8px]">
            <CircleCheck />
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <p className="m-[14px_0_0] text-[13px] text-[#f2b89a]">
        Saved to your playbook. The next report like this starts here.
      </p>
    </div>
  );
}

/** One picture per story step, in order. */
const VISUALS = [Booking, BriefReady, LiveNumbers, TheirScreen, CrmNote, FollowUp, Won];

export type StoryStep = {
  Visual: (props: { ind: Industry }) => React.ReactNode;
  text: (ind: Industry) => { time: string; title: string; body: string };
};

/**
 * A scroll story: up to seven steps down the left. On wide screens with
 * scroll-driven animation support and motion allowed, each step's picture
 * fades in on a sticky stage at the right. On narrower screens each picture
 * sits under its step and rises in as it scrolls into view, then fades out
 * as it leaves; the rail fills as you scroll on every width. CSS only, see
 * `.story` in globals.css; without scroll-driven animation or with reduced
 * motion the pictures simply sit under their steps.
 */
export function ScrollStory({
  heading,
  sub,
  pickerLabel,
  steps,
  id,
}: {
  heading: string;
  sub: string;
  pickerLabel: string;
  steps: StoryStep[];
  id?: string;
}) {
  return (
    <section id={id} className="story [border-top:1px_solid_rgba(241,236,246,.10)] p-[40px_0_80px]">
      <div className="w">
        <h2 className="h2 pt-[80px]">
          {heading}
          <br />
          <span>{sub}</span>
        </h2>
        <div className="mt-[28px]">
          <IndustryPicker label={pickerLabel} />
        </div>
        <div className="relative mt-[24px] flex gap-[64px]">
          <div className="relative min-w-0 [flex:1_1_0] pl-[28px]">
            <div
              aria-hidden="true"
              className="absolute top-[40px] bottom-[40px] left-0 w-[1px] bg-[rgba(241,236,246,.10)]"
            >
              <i className="rail block h-full w-[1px] bg-[linear-gradient(#f2b89a,rgba(242,184,154,.2))] [transform-origin:top]" />
            </div>
            <ol className="m-0 list-none p-0">
              {steps.map(({ Visual, text }, step) => (
                <li
                  key={step}
                  className={cn(
                    "step flex min-h-[560px] flex-col justify-center p-[40px_0] max-[999.98px]:min-h-0 max-[999.98px]:p-[28px_0]",
                    `st${step + 1}`,
                  )}
                >
                  <PerIndustry>
                    {(ind) => {
                      const s = text(ind);
                      return (
                        <div className="flex flex-col gap-[14px]">
                          <span className="stx font-mono text-[13px] text-[#f2b89a]">{s.time}</span>
                          <h3 className="m-0 font-serif text-[44px] leading-[1.05] font-normal tracking-[-0.04em] max-[760px]:text-[34px]">
                            {s.title}
                          </h3>
                          <p className="m-0 max-w-[480px] text-[17px] leading-[1.65] text-[#9a96aa]">
                            {s.body}
                          </p>
                          <div className="inl mt-[16px] max-w-[520px]">
                            <Visual ind={ind} />
                          </div>
                        </div>
                      );
                    }}
                  </PerIndustry>
                </li>
              ))}
            </ol>
          </div>
          <div className="stk" aria-hidden="true">
            <div className="sticky top-[160px] h-[460px]">
              {steps.map(({ Visual }, step) => (
                <div key={step} className={cn("layer absolute inset-0 flex items-center", `ly${step + 1}`)}>
                  <PerIndustry className="w-full">{(ind) => <Visual ind={ind} />}</PerIndustry>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** "From booked to signed": one prospect through the week, Monday booking to signed. */
export function Story() {
  return (
    <ScrollStory
      heading="From Booked to Signed."
      sub="Follow One Prospect Through the Week."
      pickerLabel="Sample prospect:"
      steps={VISUALS.map((Visual, step) => ({ Visual, text: (ind) => ind.story[step]! }))}
    />
  );
}
