import Link from "next/link";
import type { Industry } from "@/components/home/industries";
import { Booking, BriefReady, CrmNote, LogoTile, PANEL, ScrollStory, type StoryStep } from "@/components/home/story";
import { ToolLogo } from "@/components/site/tool-logo";
import { TOOLS, type Tool } from "@/lib/integrations";
import { cn } from "@/lib/utils";

/** Tools on the ring around prepwon in the hero picture, clockwise from the top. */
const RING: Tool[] = [
  TOOLS.googleCalendar,
  TOOLS.zoom,
  TOOLS.hubspot,
  TOOLS.slack,
  TOOLS.outlookCalendar,
  TOOLS.googleMeet,
  TOOLS.gohighlevel,
  TOOLS.teams,
];

/** Hero picture: prepwon in the middle, each tool linked by a line that carries data in. */
function Hub() {
  const points = RING.map((_, i) => {
    const a = (i / RING.length) * Math.PI * 2 - Math.PI / 2;
    return { x: 50 + Math.cos(a) * 38, y: 50 + Math.sin(a) * 38 };
  });
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[480px]">
      <div
        aria-hidden="true"
        className="absolute inset-[12%] rounded-full [border:1px_solid_rgba(241,236,246,.08)] bg-[radial-gradient(circle,rgba(242,184,154,.10),transparent_65%)]"
      />
      <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
        {points.map((p, i) => (
          <line
            key={RING[i]!.name}
            x1={50}
            y1={50}
            x2={p.x}
            y2={p.y}
            className="flow"
            stroke="rgba(242,184,154,.55)"
            strokeWidth={0.35}
            strokeLinecap="round"
            style={{ animationDelay: `${i * -0.35}s` }}
          />
        ))}
      </svg>
      {RING.map((tool, i) => (
        <span
          key={tool.name}
          className={cn(
            "bf1 absolute -translate-x-1/2 -translate-y-1/2 rounded-[11px] [box-shadow:0_10px_30px_-10px_rgba(0,0,0,.8)]",
          )}
          style={{ left: `${points[i]!.x}%`, top: `${points[i]!.y}%` }}
        >
          <LogoTile src={tool.logo} alt={tool.name} size={20} />
        </span>
      ))}
      <div className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-[8px] rounded-[18px] [border:1px_solid_rgba(242,184,154,.35)] bg-[#16172a] p-[16px_20px] [box-shadow:0_30px_80px_-30px_rgba(242,184,154,.45)]">
        <span className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-[10px] bg-[linear-gradient(160deg,#4a5288,#2c3258)]">
          <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#f2b89a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7" />
          </svg>
        </span>
        <span className="font-serif text-[20px] tracking-[-0.03em]">prepwon</span>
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
          <Hub />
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
