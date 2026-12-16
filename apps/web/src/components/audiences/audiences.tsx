import { Building2, Handshake, Rocket, Users } from "lucide-react";
import Link from "next/link";
import type { Industry } from "@/components/home/industries";
import { BriefReady, LogoTile, PANEL, ScrollStory, type StoryStep } from "@/components/home/story";
import { Check } from "@/components/site/check";
import { cn } from "@/lib/utils";

const REVEAL = ["bf1", "bf2", "bf3", "bf4", "bf5"];

type Audience = {
  id: string;
  name: string;
  Icon: typeof Users;
  /** One line under the name in the hero picture. */
  line: string;
  title: string;
  body: (ind: Industry) => string;
  points: string[];
};

export const AUDIENCES: Audience[] = [
  {
    id: "agencies",
    name: "Agencies and Consultants",
    Icon: Building2,
    line: "Every rep sells from the same service menu",
    title: "Prepare Every Discovery Call Against Your Own Service Menu.",
    body: (ind) =>
      `Your calls cover a different industry every day. When ${ind.company} books, prepwon matches what it finds to your services and prices, so whichever rep takes the call walks in with the same research and the right offer.`,
    points: [
      "Your services and prices in one playbook every rep uses",
      "The notetaker joins under your agency's name",
      "Notes land on the contact in GoHighLevel or HubSpot",
    ],
  },
  {
    id: "founders",
    name: "Founder-Led Businesses",
    Icon: Rocket,
    line: "Homework done before every booked call",
    title: "Sell Like You Had a Day to Prepare.",
    body: (ind) =>
      `You run the business and the sales calls. A few minutes after ${ind.firstName} books, the pre-call report is in Slack with the likely problem and the first question, so you stop winging discovery.`,
    points: [
      "A pre-call report before every booked call",
      "The next question on screen while you talk",
      "Follow-up notes written for you",
    ],
  },
  {
    id: "teams",
    name: "Small Sales Teams",
    Icon: Users,
    line: "The same good call from every rep",
    title: "The Same Good Call, From Every Rep.",
    body: () =>
      "New reps ask different questions and log different notes. Every rep gets the same pre-call report and co-pilot, and each call's numbers and next step land in the CRM where the manager can see them.",
    points: [
      "Owner, Manager and Rep roles",
      "Each rep sees their own calls; managers see all",
      "Every call's five numbers saved in the CRM",
    ],
  },
  {
    id: "advisors",
    name: "Advisors and Chambers",
    Icon: Handshake,
    line: "Meet members already knowing their trade",
    title: "Meet a Member Business Already Knowing Its Trade.",
    body: (ind) =>
      `You meet many small businesses, each in its own trade. Before you meet ${ind.firstName}, prepwon reads the website and lists what usually goes wrong for a ${ind.label.toLowerCase()}, so the meeting starts with their goals, not small talk.`,
    points: [
      "A quick read of any business from its website",
      "The problems usual for each industry",
      "The five profit numbers as a shared language",
    ],
  },
];

/** Hero picture: the four kinds of team, revealed one by one. */
function AudienceList() {
  return (
    <div className={PANEL}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-[12px] gap-y-[4px]">
        <span className="text-[14px] font-semibold">Who Uses prepwon</span>
        <span className="ml text-[10.5px]">One Tool, Four Ways</span>
      </div>
      <ul className="m-[18px_0_0] flex list-none flex-col gap-[6px] p-0">
        {AUDIENCES.map((a, i) => (
          <li key={a.id}>
            <a
              href={`#${a.id}`}
              className={cn(
                REVEAL[i + 1],
                "flex items-center gap-[12px] rounded-[12px] p-[10px_12px] no-underline [border:1px_solid_rgba(241,236,246,.10)] hover:[border-color:rgba(242,184,154,.45)]",
              )}
            >
              <span className="flex size-[34px] flex-none items-center justify-center rounded-[9px] bg-[rgba(242,184,154,.12)] text-[#f2b89a]">
                <a.Icon aria-hidden="true" className="size-[17px]" strokeWidth={1.75} />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-[14.5px] font-semibold text-[#f3efe7]">{a.name}</span>
                <span className="text-[13px] text-[#9a96aa]">{a.line}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AudienceHero() {
  return (
    <section className="relative p-[76px_0_110px]">
      <div className="w grid grid-cols-[repeat(auto-fit,minmax(min(520px,100%),1fr))] items-center gap-[48px]">
        <div className="flex flex-col gap-[26px]">
          <h1 className="h1 up d1 m-0 font-serif text-[84px] leading-[.98] font-normal tracking-[-0.055em] max-[760px]:text-[52px]">
            For Anyone Whose Next Sale Starts on a{" "}
            <span className="bg-[linear-gradient(100deg,#f2b89a_10%,#e9e2f2_90%)] bg-clip-text pr-[.06em] text-transparent italic [-webkit-background-clip:text]">
              Call.
            </span>
          </h1>
          <p className="up d2 m-0 max-w-[520px] text-[18px] leading-[1.6] text-[#9a96aa]">
            The same research, pre-call report and co-pilot, set up for how you sell: on your own, with a
            team, or for the businesses you advise.
          </p>
          <div className="up d3 flex flex-wrap gap-[12px]">
            <Link href="/start" className="b bp text-[#1e2033]">
              Start Free <span aria-hidden="true">→</span>
            </Link>
            <a href="#teams-story" className="b bg">
              Find Your Fit
            </a>
          </div>
        </div>
        <div className="up d3 min-w-0">
          <AudienceList />
        </div>
      </div>
    </section>
  );
}

/** Agencies: the booking matched to the agency's own service menu. */
function AgencyMenu({ ind }: { ind: Industry }) {
  return (
    <div className={PANEL}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-[12px] gap-y-[4px]">
        <span className="text-[14px] font-semibold">Northwind Automation</span>
        <span className="ml text-[10.5px]">Your Services</span>
      </div>
      <p className="m-[10px_0_0] text-[13.5px] text-[#9a96aa]">
        Matched for <b className="font-semibold text-[#f3efe7]">{ind.company}</b>
      </p>
      <div className="m-[14px_0_0] flex flex-col gap-[8px]">
        {ind.brief.fits.map((fit, i) => (
          <div
            key={fit.name}
            className={cn(
              REVEAL[i + 1],
              "rounded-[12px] p-[11px_14px]",
              i === 0
                ? "[border:1px_solid_rgba(242,184,154,.5)] bg-[rgba(242,184,154,.08)]"
                : "[border:1px_solid_rgba(241,236,246,.10)]",
            )}
          >
            <div className="flex flex-wrap justify-between gap-x-[10px] text-[14px]">
              <span className="font-semibold">{fit.name}</span>
              <span className="font-mono text-[12.5px] text-[#9a96aa]">{fit.score}</span>
            </div>
            <div className="mt-[8px] h-[4px] rounded-[2px] bg-[rgba(241,236,246,.08)]">
              <i className="block h-[4px] rounded-[2px] bg-[#f2b89a]" style={{ width: `${fit.score}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-[14px] flex flex-wrap items-center gap-x-[10px] gap-y-[6px] text-[13px] text-[#9a96aa]">
        <LogoTile src="/logos/gohighlevel.png" alt="GoHighLevel" size={18} />
        Note saved to the contact in GoHighLevel
      </div>
    </div>
  );
}

const REPS: [string, string, number][] = [
  ["Ana", "AR", 5],
  ["Ben", "BK", 4],
  ["Cara", "CM", 4],
  ["Dev", "DP", 3],
];

/** Small teams: the manager's view of the week. */
function TeamWeek({ ind }: { ind: Industry }) {
  return (
    <div className={PANEL}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-[12px] gap-y-[4px]">
        <span className="text-[14px] font-semibold">Team Calls</span>
        <span className="ml text-[10.5px]">This Week</span>
      </div>
      <ul className="m-[16px_0_0] flex list-none flex-col gap-[8px] p-0">
        {REPS.map(([name, initials, calls], i) => (
          <li
            key={name}
            className={cn(
              REVEAL[i + 1],
              "flex flex-wrap items-center gap-x-[12px] gap-y-[6px] rounded-[12px] p-[10px_12px] [border:1px_solid_rgba(241,236,246,.10)]",
            )}
          >
            <span className="flex size-[32px] flex-none items-center justify-center rounded-full bg-[linear-gradient(160deg,#4a5288,#2c3258)] text-[12px] font-semibold">
              {initials}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[14px] font-semibold">{name}</span>
              <span className="text-[12.5px] text-[#9a96aa]">
                {i === 0 ? `Next: ${ind.company}` : `${calls} calls · all reports read`}
              </span>
            </span>
            <span className="font-mono text-[12px] text-[#8fd1a6]">
              {calls}/{calls} Notes
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Advisors: what usually goes wrong in this member's trade. */
function MemberMeeting({ ind }: { ind: Industry }) {
  return (
    <div className={PANEL}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-[12px] gap-y-[4px]">
        <span className="text-[14px] font-semibold">Member Meeting · {ind.company}</span>
        <span className="ml text-[10.5px]">{ind.label}</span>
      </div>
      <p className="m-[10px_0_0] text-[13.5px] text-[#9a96aa]">Usually goes wrong in this industry:</p>
      <ul className="m-[12px_0_0] flex list-none flex-col gap-[8px] p-0">
        {ind.patterns.map((p, i) => (
          <li
            key={p.problem}
            className={cn(
              REVEAL[i + 1],
              "flex flex-col gap-[4px] rounded-[12px] p-[11px_14px]",
              p.found
                ? "[border:1px_solid_rgba(242,184,154,.5)] bg-[rgba(242,184,154,.08)]"
                : "[border:1px_solid_rgba(241,236,246,.10)]",
            )}
          >
            <span className="text-[14px] font-semibold">{p.problem}</span>
            <span className={cn("text-[13px]", p.found ? "text-[#f2b89a]" : "text-[#9a96aa]")}>
              {p.found ? `Seen on their site: ${p.found}` : "Worth asking about"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const VISUALS = [AgencyMenu, BriefReady, TeamWeek, MemberMeeting];

const STEPS: StoryStep[] = AUDIENCES.map((a, i) => ({
  Visual: VISUALS[i]!,
  text: (ind) => ({ time: a.name, title: a.title, body: a.body(ind) }),
}));

export function AudienceStory() {
  return (
    <ScrollStory
      id="teams-story"
      heading="Four Ways to Sell."
      sub="One Booking, Seen by Each."
      pickerLabel="Their prospect:"
      steps={STEPS}
    />
  );
}

/** What each kind of team gets, as cards with a small picture each. */
export function AudienceCards() {
  return (
    <section className="p-[40px_0_130px]">
      <div className="w flex flex-col gap-[48px]">
        <h2 className="h2">
          Set Up for How You Sell.
          <br />
          <span>Pick What Fits Your Team.</span>
        </h2>
        <div className="grid grid-cols-1 gap-[16px] md:grid-cols-2">
          {AUDIENCES.map((a) => (
            <article key={a.id} id={a.id} className="pn flex scroll-mt-[24px] flex-col gap-[16px] p-[26px]">
              <div className="flex items-center gap-[12px]">
                <span className="flex size-[40px] flex-none items-center justify-center rounded-[11px] bg-[rgba(242,184,154,.12)] text-[#f2b89a]">
                  <a.Icon aria-hidden="true" className="size-[20px]" strokeWidth={1.75} />
                </span>
                <h3 className="m-0 font-serif text-[28px] leading-[1.1] font-normal tracking-[-0.03em]">{a.name}</h3>
              </div>
              <ul className="m-0 flex list-none flex-col gap-[10px] p-0 text-[15.5px]">
                {a.points.map((point) => (
                  <li key={point} className="flex items-start gap-[10px]">
                    <Check />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Otaku Solutions built it for its own calls first. */
export function OwnCalls() {
  return (
    <section className="p-[0_0_40px]">
      <div className="w">
        <div className="pn flex flex-wrap items-center justify-between gap-[28px] p-[36px] max-[760px]:p-[24px]">
          <div className="flex max-w-[700px] flex-col gap-[10px]">
            <span className="ml text-[11px] text-[#f2b89a]">Built in Use</span>
            <h2 className="m-0 font-serif text-[36px] leading-[1.1] font-normal tracking-[-0.03em]">
              Built for Our Own Sales Calls First.
            </h2>
            <p className="m-0 text-[16.5px] leading-[1.6] text-[#9a96aa]">
              Otaku Solutions, an automation and AI agency, built prepwon to prepare its own discovery calls and
              uses it on every one of them.
            </p>
          </div>
          <a className="b bg" href="https://otakusolutions.io">
            About Otaku Solutions
          </a>
        </div>
      </div>
    </section>
  );
}
