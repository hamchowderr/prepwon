"use client";

import Link from "next/link";
import { forwardRef, useRef } from "react";
import { AnimatedBeam } from "@/components/ui/animated-beam";
import type { Industry } from "@/components/home/industries";
import { Booking, BriefReady, CrmNote, LogoTile, PANEL, ScrollStory, type StoryStep } from "@/components/home/story";
import { ToolLogo } from "@/components/site/tool-logo";
import { TOOLS, type Tool } from "@/lib/integrations";
import { cn } from "@/lib/utils";

/** Tools that feed prepwon (left) and tools it sends to (right) in the hero picture. */
const INPUTS: Tool[] = [TOOLS.googleCalendar, TOOLS.zoom, TOOLS.googleMeet, TOOLS.teams];
const OUTPUTS: Tool[] = [TOOLS.slack, TOOLS.hubspot, TOOLS.gohighlevel, TOOLS.telegram];

const Node = forwardRef<HTMLDivElement, { tool: Tool }>(function Node({ tool }, ref) {
  return (
    <div
      ref={ref}
      title={tool.name}
      className="relative z-10 flex size-[52px] items-center justify-center rounded-full bg-[#fffefa] [box-shadow:0_0_0_6px_rgba(14,15,28,1),0_14px_30px_-12px_rgba(0,0,0,.9)] max-[760px]:size-[44px]"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={tool.logo} alt={tool.name} width={24} height={24} className="object-contain" />
    </div>
  );
});

/** Hero picture: bookings and calls flow into prepwon; reports and notes flow out (Magic UI Animated Beam). */
function Beams() {
  const box = useRef<HTMLDivElement>(null);
  const hub = useRef<HTMLDivElement>(null);
  const ins = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const outs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  return (
    <div className="pn relative overflow-hidden p-[22px_26px] max-[760px]:p-[18px]">
      <div className="mb-[18px] flex justify-between">
        <span className="ml text-[10.5px]">Comes In</span>
        <span className="ml text-[10.5px]">Goes Out</span>
      </div>
      <div ref={box} className="relative flex h-[380px] items-stretch justify-between max-[760px]:h-[320px]">
        <div className="flex flex-col justify-between">
          {INPUTS.map((t, i) => (
            <Node key={t.name} ref={ins[i]} tool={t} />
          ))}
        </div>
        <div className="flex items-center">
          <div
            ref={hub}
            className="relative z-10 flex flex-col items-center gap-[8px] rounded-[20px] [border:1px_solid_rgba(242,184,154,.4)] bg-[#16172a] p-[18px_20px] [box-shadow:0_0_0_8px_rgba(14,15,28,1),0_30px_80px_-20px_rgba(242,184,154,.45)] max-[760px]:p-[12px_14px]"
          >
            <span className="inline-flex size-[40px] items-center justify-center rounded-[11px] bg-[linear-gradient(160deg,#4a5288,#2c3258)]">
              <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#f2b89a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7" />
              </svg>
            </span>
            <span className="font-serif text-[20px] tracking-[-0.03em] max-[760px]:text-[17px]">prepwon</span>
          </div>
        </div>
        <div className="flex flex-col justify-between">
          {OUTPUTS.map((t, i) => (
            <Node key={t.name} ref={outs[i]} tool={t} />
          ))}
        </div>
        {ins.map((r, i) => (
          <AnimatedBeam
            key={`in-${i}`}
            containerRef={box}
            fromRef={r}
            toRef={hub}
            endXOffset={-40}
            duration={4}
            delay={i * 0.4}
            pathColor="#f1ecf6"
            pathOpacity={0.12}
            gradientStartColor="#f2b89a"
            gradientStopColor="#e9e2f2"
          />
        ))}
        {outs.map((r, i) => (
          <AnimatedBeam
            key={`out-${i}`}
            containerRef={box}
            fromRef={hub}
            toRef={r}
            startXOffset={40}
            duration={4}
            delay={1.6 + i * 0.4}
            pathColor="#f1ecf6"
            pathOpacity={0.12}
            gradientStartColor="#f2b89a"
            gradientStopColor="#e9e2f2"
          />
        ))}
      </div>
    </div>
  );
}

export function IntegrationsHero() {
  return (
    <section className="relative p-[76px_0_110px]">
      <div className="w grid grid-cols-[repeat(auto-fit,minmax(min(520px,100%),1fr))] items-center gap-[48px]">
        <div className="flex flex-col gap-[26px]">
          <h1 className="h1 up d1 m-0 font-serif text-[84px] leading-[.98] font-normal tracking-[-0.055em] max-[760px]:text-[52px]">
            Works With the Tools You{" "}
            <span className="bg-[linear-gradient(100deg,#f2b89a_10%,#e9e2f2_90%)] bg-clip-text pr-[.06em] text-transparent italic [-webkit-background-clip:text]">
              Already
            </span>{" "}
            Use.
          </h1>
          <p className="up d2 m-0 max-w-[520px] text-[18px] leading-[1.6] text-[#9a96aa]">
            Connect your calendar, meeting app, CRM and team chat. prepwon sees each booking, joins the call,
            sends you the pre-call report and files the notes where your team already works.
          </p>
          <div className="up d3 flex flex-wrap gap-[12px]">
            <Link href="/start" className="b bp text-[#1e2033]">
              Start Free <span aria-hidden="true">→</span>
            </Link>
            <a href="#all-tools" className="b bg">
              See Every Tool
            </a>
          </div>
        </div>
        <div className="up d3 min-w-0">
          <Beams />
        </div>
      </div>
    </section>
  );
}

const PLATFORM_LOGO: Record<string, string> = {
  Zoom: TOOLS.zoom.logo,
  "Google Meet": TOOLS.googleMeet.logo,
  "Microsoft Teams": TOOLS.teams.logo,
};

/** Meeting apps: the notetaker in the call beside you and the prospect. */
function MeetingJoin({ ind }: { ind: Industry }) {
  const tiles: { name: string; initials: string; note?: string }[] = [
    { name: ind.person, initials: ind.person.split(" ").map((w) => w[0]).join("") },
    { name: "You", initials: "YO" },
  ];
  return (
    <div className={PANEL}>
      <div className="flex flex-wrap items-center gap-x-[10px] gap-y-[4px]">
        <LogoTile src={PLATFORM_LOGO[ind.platform] ?? TOOLS.zoom.logo} alt={ind.platform} size={18} />
        <span className="text-[14px] font-semibold">Discovery Call · {ind.company}</span>
      </div>
      <div className="m-[16px_0_0] grid grid-cols-2 gap-[8px]">
        {tiles.map((t) => (
          <div
            key={t.name}
            className="flex aspect-[4/3] flex-col items-center justify-center gap-[8px] rounded-[12px] bg-[linear-gradient(160deg,#232849,#181a30)]"
          >
            <span className="flex size-[44px] items-center justify-center rounded-full bg-[linear-gradient(160deg,#4a5288,#2c3258)] text-[14px] font-semibold">
              {t.initials}
            </span>
            <span className="text-[12.5px] text-[#9a96aa]">{t.name}</span>
          </div>
        ))}
      </div>
      <div className="bf2 mt-[8px] flex flex-wrap items-center gap-x-[12px] gap-y-[6px] rounded-[12px] [border:1px_solid_rgba(242,184,154,.45)] bg-[rgba(242,184,154,.08)] p-[12px_14px]">
        <span className="wv flex h-[22px] items-end gap-[3px]" aria-hidden="true">
          {[0.5, 0.9, 0.6, 1, 0.7].map((h, i) => (
            <i key={i} className="block w-[3px] rounded-[2px] bg-[#f2b89a]" style={{ height: `${h * 22}px`, animationDelay: `${i * 0.12}s` }} />
          ))}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-[14px] font-semibold">prepwon Notetaker</span>
          <span className="text-[12.5px] text-[#9a96aa]">Joined from your calendar · transcribing</span>
        </span>
      </div>
    </div>
  );
}

const STEPS: StoryStep[] = [
  {
    Visual: Booking,
    text: (ind) => ({
      time: "Google Calendar · Outlook",
      title: "Your Calendar Tells prepwon Who Booked.",
      body: `${ind.person} books on your calendar. prepwon sees the new event and its meeting link, and starts the research. It reads your events and never edits them.`,
    }),
  },
  {
    Visual: BriefReady,
    text: () => ({
      time: "Slack · Microsoft Teams · Telegram",
      title: "The Report Lands Where Your Team Talks.",
      body: "A few minutes later the pre-call report arrives as a message in the app your team already uses, in a direct message or a channel you pick.",
    }),
  },
  {
    Visual: MeetingJoin,
    text: (ind) => ({
      time: "Zoom · Google Meet · Microsoft Teams · Webex",
      title: "The Notetaker Joins the Call.",
      body: `At call time the notetaker joins ${ind.platform} as a named participant, transcribes the call and feeds the co-pilot on your screen.`,
    }),
  },
  {
    Visual: CrmNote,
    text: () => ({
      time: "GoHighLevel · HubSpot · Salesforce · FluentCRM",
      title: "Notes Go Straight Into Your CRM.",
      body: "After the call the note, the numbers and the next step are added to the contact, so nobody copies anything over by hand.",
    }),
  },
];

export function IntegrationsStory() {
  return (
    <ScrollStory
      id="how-it-connects"
      heading="One Booking, Four Tools."
      sub="Each One Does Its Part."
      pickerLabel="Sample prospect:"
      steps={STEPS}
    />
  );
}

const GROUPS: { title: string; does: string; tools: { tool: Tool; what: string }[] }[] = [
  {
    title: "Calendars",
    does: "Sees each booked call and its meeting link.",
    tools: [
      { tool: TOOLS.googleCalendar, what: "Reads events and meeting links" },
      { tool: TOOLS.outlookCalendar, what: "Reads events and meeting links" },
    ],
  },
  {
    title: "Meeting Apps",
    does: "The notetaker joins and transcribes.",
    tools: [
      { tool: TOOLS.zoom, what: "Joins by link or from your calendar" },
      { tool: TOOLS.googleMeet, what: "Joins by link or from your calendar" },
      { tool: TOOLS.teams, what: "Joins by link or from your calendar" },
      { tool: TOOLS.webex, what: "Joins by link or from your calendar" },
    ],
  },
  {
    title: "CRMs",
    does: "Reads the contact before the call, adds the note after.",
    tools: [
      { tool: TOOLS.gohighlevel, what: "Contacts, form answers, notes and custom fields" },
      { tool: TOOLS.hubspot, what: "Contacts, companies, notes and properties" },
      { tool: TOOLS.salesforce, what: "Leads, contacts, notes and fields" },
      { tool: TOOLS.fluentcrm, what: "Contacts, custom fields and notes in WordPress" },
    ],
  },
  {
    title: "Team Chat",
    does: "Pre-call reports and call summaries.",
    tools: [
      { tool: TOOLS.slack, what: "A direct message or a channel you pick" },
      { tool: TOOLS.teams, what: "A chat message from the prepwon app" },
      { tool: TOOLS.telegram, what: "Messages from the prepwon bot" },
    ],
  },
];

/** Every tool, grouped by what it does. */
export function AllTools() {
  return (
    <section id="all-tools" className="scroll-mt-[24px] p-[40px_0_80px]">
      <div className="w flex flex-col gap-[48px]">
        <h2 className="h2">
          Every Tool prepwon Connects To.
          <br />
          <span>Grouped by What It Does.</span>
        </h2>
        <div className="grid grid-cols-1 gap-[16px] md:grid-cols-2">
          {GROUPS.map((g) => (
            <article key={g.title} className="pn flex flex-col gap-[16px] p-[26px] max-[760px]:p-[20px]">
              <div className="flex flex-col gap-[6px]">
                <h3 className="m-0 font-serif text-[28px] leading-[1.1] font-normal tracking-[-0.03em]">{g.title}</h3>
                <p className="m-0 text-[15px] text-[#9a96aa]">{g.does}</p>
              </div>
              <ul className="m-0 flex list-none flex-col gap-[8px] p-0">
                {g.tools.map(({ tool, what }) => (
                  <li
                    key={tool.name}
                    className="flex items-center gap-[12px] rounded-[12px] bg-[rgba(255,255,255,.03)] p-[12px_14px]"
                  >
                    <ToolLogo src={tool.logo} alt="" />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-[15px] font-semibold">{tool.name}</span>
                      <span className="text-[13px] text-[#9a96aa]">{what}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <div className="pn flex flex-wrap items-center justify-between gap-[20px] p-[28px] max-[760px]:p-[20px]">
          <div className="flex max-w-[680px] flex-col gap-[6px]">
            <h3 className="m-0 font-serif text-[26px] font-normal tracking-[-0.03em]">Using Another CRM?</h3>
            <p className="m-0 text-[15.5px] text-[#9a96aa]">
              Every pre-call report and call summary can be copied into any CRM.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
