import Link from "next/link";
import { CreditCard, Globe, MailCheck } from "lucide-react";
import { StartForm } from "@/components/site/start-form";
import { cn } from "@/lib/utils";
import type { Industry } from "./industries";
import { INDUSTRIES } from "./industries";
import { IndustryIcon, PerIndustry } from "./picker";

const WAVE_DELAYS = ["0s", "0.3s", "0.15s", "0.45s", "0.05s", "0.35s", "0.2s", "0.5s", "0.1s", "0.4s"];
const LINE_CLASSES = ["t1", "t2", "t3", "t4"];

/** Background glows and the faint grid behind the hero. */
export function HeroBackdrop() {
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[0_0_auto_0] h-[1100px] bg-[radial-gradient(40%_45%_at_18%_8%,rgba(242,184,154,.16),transparent_70%),radial-gradient(35%_40%_at_85%_30%,rgba(59,66,109,.45),transparent_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[0_0_auto_0] h-[1000px] bg-[linear-gradient(rgba(241,236,246,.10)_1px,transparent_1px),linear-gradient(90deg,rgba(241,236,246,.10)_1px,transparent_1px)] bg-[size:80px_80px] opacity-45 [mask-image:radial-gradient(60%_60%_at_50%_20%,#000,transparent_75%)]"
      />
    </>
  );
}

function CallLine({ line, index }: { line: Industry["call"]["lines"][number]; index: number }) {
  const before = line.mark ? line.text.slice(0, line.text.indexOf(line.mark)) : line.text;
  return (
    <p className={cn(LINE_CLASSES[index], "m-0 text-[14.5px] leading-[1.5] text-[#9a96aa]")}>
      <b className="font-semibold text-[#f3efe7]">{line.who}</b>&nbsp; {before}
      {line.mark && (
        <mark className="rounded-[3px] bg-[rgba(253,204,92,.2)] p-[0_3px] text-[#fdcc5c]">{line.mark}</mark>
      )}
    </p>
  );
}

/** The live co-pilot card: transcript, the five numbers, the next question and the best offer. */
function CallCard({ ind }: { ind: Industry }) {
  const { call } = ind;
  return (
    <div className="pn relative overflow-hidden p-0 [box-shadow:0_40px_120px_-40px_rgba(242,184,154,.35),inset_0_1px_0_rgba(255,255,255,.05)]">
      <div className="flex items-center gap-[12px] [border-bottom:1px_solid_rgba(241,236,246,.10)] p-[14px_18px]">
        <span className="h-[8px] w-[8px] rounded-full bg-[#e5484d] [box-shadow:0_0_12px_#e5484d]" />
        <span className="font-mono text-[13px] text-[#f3efe7]">14:32</span>
        <span className="flex-none text-[14px] font-semibold whitespace-nowrap text-[#f3efe7]">{ind.person}</span>
        <span className="min-w-0 truncate text-[13px] text-[#9a96aa]">
          {ind.company} · {ind.platform}
        </span>
        <span className="wv ml-auto flex h-[18px] flex-none items-center gap-[3px]" aria-hidden="true">
          {WAVE_DELAYS.map((delay) => (
            <i
              key={delay}
              className="block h-[18px] w-[3px] rounded-[2px] bg-[#f2b89a] [transform-origin:center]"
              style={{ animationDelay: delay }}
            />
          ))}
        </span>
      </div>
      <div className="flex flex-col gap-[14px] p-[18px]">
        <div className="flex min-h-[92px] flex-col gap-[6px]">
          {call.lines.map((line, i) => (
            <CallLine key={i} line={line} index={i} />
          ))}
        </div>
        <div className="grid grid-cols-6 gap-[8px] sm:grid-cols-5">
          {call.metrics.map((m) => (
            <div
              key={m.label}
              className={cn(
                "min-w-0 rounded-[10px] p-[10px_12px] max-sm:col-span-2 max-sm:[&:nth-child(n+4)]:col-span-3",
                m.weak
                  ? "[border:1px_solid_rgba(253,204,92,.5)] bg-[rgba(253,204,92,.08)]"
                  : "[border:1px_solid_rgba(241,236,246,.10)] bg-[rgba(255,255,255,.02)]",
              )}
            >
              <span className={cn("ml block text-[10.5px] whitespace-nowrap", m.weak && "text-[#fdcc5c]")}>
                {m.label}
              </span>
              <span
                className={cn("mt-[2px] block font-serif text-[24px] tracking-[-0.03em]", m.weak && "nv")}
              >
                {m.value}
              </span>
            </div>
          ))}
        </div>
        <div className="grid rounded-[14px] [border:1px_solid_rgba(255,255,255,.08)] bg-[linear-gradient(160deg,#343b66,#232849)] p-[18px_20px]">
          <span className="ml text-[11px] text-[#fdcc5c]">Ask Next</span>
          <p className="a1 [grid-area:2/1] m-[8px_0_0] font-serif text-[25px] max-[520px]:text-[22px] leading-[1.2] tracking-[-0.02em] opacity-0">
            &ldquo;{call.askFirst}&rdquo;
          </p>
          <p className="a2 [grid-area:2/1] m-[8px_0_0] font-serif text-[25px] max-[520px]:text-[22px] leading-[1.2] tracking-[-0.02em]">
            &ldquo;{call.askNext}&rdquo;
          </p>
        </div>
        <div className="of flex flex-wrap items-center justify-between gap-[12px] rounded-[12px] [border:1px_solid_rgba(143,209,166,.35)] bg-[rgba(47,107,69,.18)] p-[12px_16px]">
          <span className="text-[14px] text-[#f3efe7]">
            Best offer now · <b className="font-bold">{call.offer}</b>
          </span>
          <span className="font-serif text-[22px] tracking-[-0.02em] text-[#b9e6c8]">{call.offerValue}</span>
        </div>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="relative p-[76px_0_120px]">
      <div className="w grid grid-cols-[repeat(auto-fit,minmax(min(520px,100%),1fr))] items-center gap-[48px]">
        <div className="flex flex-col gap-[26px]">
          <Link
            href="/product"
            className="up inline-flex items-center gap-[10px] self-start rounded-[10px] [border:1px_solid_rgba(241,236,246,.10)] p-[6px_10px_6px_6px] text-[13px] text-[#9a96aa] no-underline"
          >
            <span className="rounded-[6px] bg-[rgba(242,184,154,.14)] p-[3px_7px] font-mono text-[11px] text-[#f2b89a]">
              NEW
            </span>
            Live co-pilot for Zoom, Meet and Teams →
          </Link>
          <h1 className="h1 up d1 m-0 font-serif text-[92px] leading-[.96] font-normal tracking-[-0.055em]">
            Turn Booked Calls Into{" "}
            <span className="bg-[linear-gradient(100deg,#f2b89a_10%,#e9e2f2_90%)] bg-clip-text pr-[.06em] text-transparent italic [-webkit-background-clip:text]">
              Signed
            </span>{" "}
            Clients.
          </h1>
          <p className="up d2 m-0 max-w-[520px] text-[18px] leading-[1.6] font-normal text-[#9a96aa]">
            prepwon learns each prospect&apos;s business before you meet, gives you the questions that fill
            the gaps, guides you through the call, and writes the follow-up that gets the deal signed.
          </p>
          <StartForm tone="night" askEmail={false} className="up d3" />
          <ul
            aria-label="Free to start"
            className="up d4 m-[-4px_0_0_0] flex list-none justify-center gap-x-[12px] p-0 text-[12.5px] whitespace-nowrap max-[379px]:gap-x-[8px] max-[379px]:text-[11.5px] text-[#9a96aa] sm:gap-x-[20px] sm:text-[13.5px]"
          >
            {(
              [
                [CreditCard, "No credit card"],
                [MailCheck, "No password"],
                [Globe, "Built from your site"],
              ] as const
            ).map(([Icon, item]) => (
              <li key={item} className="flex items-center gap-[6px]">
                <Icon aria-hidden="true" className="size-[15px] flex-none text-[#f2b89a]" strokeWidth={1.75} />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="up d3 flex min-w-0 flex-col gap-[12px]">
          <div className="flex flex-col gap-[8px]">
            <div
              role="group"
              aria-label="Sample industry"
              className="grid grid-cols-2 gap-[8px] sm:grid-cols-4"
            >
              {INDUSTRIES.map((ind) => (
                <label
                  key={ind.id}
                  htmlFor={`ind-${ind.id}`}
                  className={cn("pk pkb justify-center p-[0_10px] whitespace-nowrap", `pk-${ind.id}`)}
                >
                  <IndustryIcon id={ind.id} />
                  {ind.label}
                </label>
              ))}
            </div>
          </div>
          <PerIndustry>{(ind) => <CallCard ind={ind} />}</PerIndustry>
        </div>
      </div>
    </section>
  );
}
