import { CalendarCheck, FileText, Layers, MessageCircleQuestion, Search } from "lucide-react";
import Link from "next/link";
import type { Industry } from "@/components/home/industries";
import { PerIndustry } from "@/components/home/picker";
import { Booking, BriefReady, LiveNumbers, PANEL, ScrollStory, type StoryStep } from "@/components/home/story";
import { CircleCheck } from "@/components/site/check";
import { cn } from "@/lib/utils";

const STAGE_ICONS = [CalendarCheck, Search, Layers, FileText, MessageCircleQuestion];
/** Staggered reveal classes from globals.css, one per stage. */
const REVEAL = ["bf1", "bf2", "bf3", "bf4", "bf5"];

function stages(ind: Industry): [string, string][] {
  return [
    ["Call Booked", `${ind.person} · ${ind.booking.day}`],
    ["Researching the Business", `${ind.domain}, reviews, listings`],
    ["Checking Industry Problems", `${ind.label} playbook`],
    ["Pre-Call Report Ready", `Sent to Slack at ${ind.briefReady.time}`],
    ["On the Call", `Questions ready for ${ind.firstName}`],
  ];
}

/** Hero picture: one booking moving through the five stages. */
function Pipeline({ ind }: { ind: Industry }) {
  return (
    <div className={PANEL}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-[12px] gap-y-[4px]">
        <span className="text-[14px] font-semibold">{ind.company}</span>
        <span className="ml text-[10.5px]">Before the Call</span>
      </div>
      <ol className="m-[18px_0_0] flex list-none flex-col gap-[6px] p-0">
        {stages(ind).map(([title, detail], i) => {
          const Icon = STAGE_ICONS[i]!;
          return (
            <li
              key={title}
              className={cn(
                REVEAL[i],
                "flex items-center gap-[12px] rounded-[12px] p-[10px_12px]",
                i === 3 ? "[border:1px_solid_rgba(242,184,154,.45)] bg-[rgba(242,184,154,.08)]" : "[border:1px_solid_rgba(241,236,246,.10)]",
              )}
            >
              <span className="flex size-[34px] flex-none items-center justify-center rounded-[9px] bg-[rgba(242,184,154,.12)] text-[#f2b89a]">
                <Icon aria-hidden="true" className="size-[17px]" strokeWidth={1.75} />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-[14.5px] font-semibold">{title}</span>
                <span className="truncate text-[13px] text-[#9a96aa]">{detail}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function ProcessHero() {
  return (
    <section className="relative p-[76px_0_110px]">
      <div className="w grid grid-cols-[repeat(auto-fit,minmax(min(520px,100%),1fr))] items-center gap-[48px]">
        <div className="flex flex-col gap-[26px]">
          <h1 className="h1 up d1 m-0 font-serif text-[84px] leading-[.98] font-normal tracking-[-0.055em] max-[760px]:text-[52px]">
            From a Booking to a{" "}
            <span className="bg-[linear-gradient(100deg,#f2b89a_10%,#e9e2f2_90%)] bg-clip-text pr-[.06em] text-transparent italic [-webkit-background-clip:text]">
              Better
            </span>{" "}
            Sales Call.
          </h1>
          <p className="up d2 m-0 max-w-[520px] text-[18px] leading-[1.6] text-[#9a96aa]">
            When a prospect books with you, prepwon looks into their business and the problems their industry
            usually has, then hands you a pre-call report with the questions worth asking.
          </p>
          <div className="up d3 flex flex-wrap gap-[12px]">
            <Link href="/start" className="b bp text-[#1e2033]">
              Start Free <span aria-hidden="true">→</span>
            </Link>
            <a href="#process" className="b bg">
              See the Process
            </a>
          </div>
        </div>
        <div className="up d3 min-w-0">
          <PerIndustry>{(ind) => <Pipeline ind={ind} />}</PerIndustry>
        </div>
      </div>
    </section>
  );
}

/** Step 2: what the research found, each with its source. */
function Research({ ind }: { ind: Industry }) {
  const found = ind.brief.known.slice(0, 3);
  return (
    <div className={PANEL}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-[12px] gap-y-[4px]">
        <span className="text-[14px] font-semibold">Researching {ind.company}</span>
        <span className="min-w-0 font-mono text-[11.5px] break-all text-[#9a96aa]">{ind.domain}</span>
      </div>
      <ul className="m-[16px_0_0] flex list-none flex-col gap-[8px] p-0">
        {found.map((k, i) => (
          <li
            key={k.fact}
            className={cn(
              REVEAL[i + 1],
              "flex flex-col gap-[6px] rounded-[12px] [border:1px_solid_rgba(241,236,246,.10)] p-[12px_14px]",
            )}
          >
            <span className="flex gap-[8px] text-[14px] leading-[1.45]">
              <CircleCheck />
              <span>{k.fact}</span>
            </span>
            <span className="ml self-start text-[10px] text-[#f2b89a]">{k.source}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Step 3: the industry's usual problems, with the one the research points to. */
function IndustryCheck({ ind }: { ind: Industry }) {
  return (
    <div className={PANEL}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-[12px] gap-y-[4px]">
        <span className="text-[14px] font-semibold">{ind.label} Playbook</span>
        <span className="ml text-[10.5px]">Usual Problems</span>
      </div>
      <ul className="m-[16px_0_0] flex list-none flex-col gap-[8px] p-0">
        {ind.patterns.map((p, i) => (
          <li
            key={p.problem}
            className={cn(
              REVEAL[i + 1],
              "flex flex-col gap-[4px] rounded-[12px] p-[12px_14px]",
              p.found
                ? "[border:1px_solid_rgba(242,184,154,.5)] bg-[rgba(242,184,154,.08)]"
                : "[border:1px_solid_rgba(241,236,246,.10)]",
            )}
          >
            <span className="text-[14.5px] font-semibold">{p.problem}</span>
            <span className={cn("text-[13px]", p.found ? "text-[#f2b89a]" : "text-[#9a96aa]")}>
              {p.found ? `Likely here: ${p.found}` : "No sign of it yet. Worth a question on the call."}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const STEPS: StoryStep[] = [
  {
    Visual: Booking,
    text: (ind) => ({
      time: ind.story[0]!.time,
      title: "They Book a Call With You.",
      body: `${ind.person} books a call through your calendar or booking form. prepwon picks up the booking with the name, company, website and any answers given. You set up nothing per call.`,
    }),
  },
  {
    Visual: Research,
    text: (ind) => ({
      time: "Right After",
      title: "prepwon Looks Into the Business.",
      body: `It reads ${ind.domain}, Google reviews and listings: what ${ind.company} sells, the prices it shows, how customers book and the software it uses. Every finding keeps its source.`,
    }),
  },
  {
    Visual: IndustryCheck,
    text: (ind) => ({
      time: "A Minute Later",
      title: "It Checks What Usually Goes Wrong in Their Industry.",
      body: `Each industry has problems that come up again and again. prepwon checks which ones the research points to for ${ind.company}. They are likely problems to confirm, not facts.`,
    }),
  },
  {
    Visual: BriefReady,
    text: (ind) => ({
      time: ind.story[1]!.time,
      title: "You Get a Pre-Call Report.",
      body: "Likely problems to confirm, what it couldn't find, the questions that fill those gaps and which of your services may fit. It lands in Slack a few minutes after the booking.",
    }),
  },
  {
    Visual: LiveNumbers,
    text: (ind) => ({
      time: ind.story[2]!.time,
      title: "You Ask About What Matters to Them.",
      body: `On the call you spend the time on ${ind.firstName}'s goals and numbers, not basic research. As ${ind.firstName} answers, the co-pilot fills in the numbers and suggests the next question.`,
    }),
  },
];

export function ProcessStory() {
  return (
    <ScrollStory
      id="process"
      heading="Five Steps Before the Call."
      sub="Follow One Booking Through prepwon."
      pickerLabel="Sample prospect:"
      steps={STEPS}
    />
  );
}

const PRINCIPLES: { title: string; body: string; picture: React.ReactNode }[] = [
  {
    title: "Every Finding Shows Its Source",
    body: "Their website, a review, a listing or the industry playbook. You can see what was found and what is a pattern.",
    picture: (
      <div className="flex flex-col gap-[6px] rounded-[10px] [border:1px_solid_rgba(241,236,246,.10)] p-[12px]">
        <span className="text-[13.5px]">New-patient exam listed at $129.</span>
        <span className="ml self-start text-[10px] text-[#f2b89a]">/pricing</span>
      </div>
    ),
  },
  {
    title: "Gaps Become Questions",
    body: "What can't be found online, like how many calls come in, becomes a question for the call instead of a guess.",
    picture: (
      <div className="rounded-[10px] bg-[linear-gradient(160deg,#343b66,#232849)] p-[12px]">
        <span className="ml text-[10px] text-[#fdcc5c]">Ask on the Call</span>
        <p className="m-[4px_0_0] font-serif text-[17px] leading-[1.25]">&ldquo;How many new-patient calls come in a month?&rdquo;</p>
      </div>
    ),
  },
  {
    title: "The Call Has the Final Word",
    body: "The report is a starting point. What the prospect tells you confirms or corrects it, and goes into your CRM.",
    picture: (
      <div className="flex items-center justify-between gap-[10px] rounded-[10px] [border:1px_solid_rgba(143,209,166,.45)] bg-[rgba(143,209,166,.08)] p-[12px]">
        <span className="text-[13.5px]">Missed new-patient calls</span>
        <span className="ml text-[10px] text-[#8fd1a6]">Confirmed</span>
      </div>
    ),
  },
];

export function Principles() {
  return (
    <section className="[border-top:1px_solid_rgba(241,236,246,.10)] p-[120px_0]">
      <div className="w flex flex-col gap-[48px]">
        <h2 className="h2 max-w-[1040px]">
          A Starting Point, Not a Verdict.
          <br />
          <span>The Call Confirms or Corrects the Report.</span>
        </h2>
        <div className="grid gap-[16px] md:grid-cols-3">
          {PRINCIPLES.map((p) => (
            <div key={p.title} className="pn flex flex-col gap-[14px] p-[22px]">
              {p.picture}
              <h3 className="m-[6px_0_0] text-[19px] font-semibold tracking-[-0.02em]">{p.title}</h3>
              <p className="m-0 text-[15px] leading-[1.6] text-[#9a96aa]">{p.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
