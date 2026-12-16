import type { Metadata } from "next";
import { SiteShell } from "@/components/site/shell";
import { TOOLS, type Tool } from "@/lib/integrations";
import { CONTACT_HREF } from "@/lib/site";

export const metadata: Metadata = {
  title: "Integrations",
  description: "Connect your calendar, meeting apps, CRM and team chat with sign-in buttons. No keys.",
};

type Card = { tool: Tool; reads: string; connect: string };

const GROUPS: { id: string; title: string; does: string; cards: Card[] }[] = [
  {
    id: "calendars",
    title: "Calendars",
    does: "Prepwon sees new bookings and sends the notetaker to calls that have a meeting link.",
    cards: [
      {
        tool: TOOLS.googleCalendar,
        reads: "Reads your events and their meeting links. Never edits your calendar.",
        connect: "Sign in with Google",
      },
      {
        tool: TOOLS.outlookCalendar,
        reads: "Reads your events and their meeting links. Never edits your calendar.",
        connect: "Sign in with Microsoft",
      },
    ],
  },
  {
    id: "meetings",
    title: "Meeting apps",
    does: "The notetaker joins as a named participant and transcribes the call.",
    cards: [TOOLS.zoom, TOOLS.googleMeet, TOOLS.teams, TOOLS.webex].map((tool) => ({
      tool,
      reads: "Joins by link or from your calendar.",
      connect: "Nothing to connect",
    })),
  },
  {
    id: "crms",
    title: "CRMs",
    does: "Reads the contact and their form answers before the call. Adds the call note and fills Prepwon's own fields after it.",
    cards: [
      {
        tool: TOOLS.gohighlevel,
        reads: "Contacts, form answers, notes and custom fields in your sub-account.",
        connect: "Sign in with GoHighLevel",
      },
      {
        tool: TOOLS.hubspot,
        reads: "Contacts, companies, notes and Prepwon properties.",
        connect: "Sign in with HubSpot",
      },
      {
        tool: TOOLS.salesforce,
        reads: "Leads, contacts, notes and Prepwon fields.",
        connect: "Sign in with Salesforce",
      },
      {
        tool: TOOLS.fluentcrm,
        reads: "Contacts, custom fields and notes on your WordPress site.",
        connect: "Connect with your site address",
      },
    ],
  },
  {
    id: "messages",
    title: "Messages",
    does: "Tells you when a brief is ready and when a call's notes are filed.",
    cards: [
      { tool: TOOLS.slack, reads: "A direct message or a channel you pick.", connect: "Add to Slack" },
      { tool: TOOLS.teams, reads: "A chat message from the Prepwon app.", connect: "Sign in with Microsoft" },
      {
        tool: TOOLS.telegram,
        reads: "Messages from the Prepwon bot after you link your account.",
        connect: "Link in Telegram",
      },
    ],
  },
];

/** The sample "Your connections" panel beside the heading. */
const SAMPLE_CONNECTIONS: { tool: Tool; connected: boolean }[] = [
  { tool: TOOLS.googleCalendar, connected: true },
  { tool: TOOLS.gohighlevel, connected: true },
  { tool: TOOLS.slack, connected: true },
  { tool: TOOLS.hubspot, connected: false },
];

function Logo({ tool, size }: { tool: Tool; size: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={tool.logo}
      alt=""
      width={size}
      height={size}
      className="flex-none object-contain"
      style={{ width: size, height: size }}
    />
  );
}

export default function IntegrationsPage() {
  return (
    <SiteShell tone="day" current="/integrations">
      <section className="p-[72px_0_48px]">
        <div className="wrap grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] items-center gap-[48px]">
          <div className="flex flex-col gap-[18px]">
            <p className="m-0 text-[15px] font-extrabold text-[#6b2f22]">Integrations</p>
            <h1 className="m-0 font-serif text-[56px] leading-[1.05] font-semibold tracking-[-0.015em] max-[760px]:text-[42px]">
              Connect with sign-in buttons. No keys.
            </h1>
            <p className="m-0 text-[19px] text-[#5e5c6e]">
              Meeting bots, web research and AI are included in your plan. You only connect your own tools,
              each with its own sign-in, and you can disconnect any of them at any time.
            </p>
          </div>
          <div className="card flex flex-col gap-[4px] p-[22px]">
            <p className="m-[0_0_8px] text-[13px] font-extrabold text-[#5e5c6e]">Your connections</p>
            {SAMPLE_CONNECTIONS.map(({ tool, connected }) => (
              <div
                key={tool.name}
                className="flex flex-wrap items-center gap-[12px] [border-top:1px_solid_#e6e1ee] p-[12px_0]"
              >
                <Logo tool={tool} size={26} />
                <span className="font-extrabold">{tool.name}</span>
                {connected ? (
                  <span className="chip ml-auto bg-[#eef6f0] text-[#2f6b45]">Connected</span>
                ) : (
                  <span className="chip ml-auto [border:1px_solid_#d9d4e6] bg-[#fbf6ee] text-[#5e5c6e]">
                    Not connected
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
      {GROUPS.map((group) => (
        <section
          key={group.id}
          id={group.id}
          aria-labelledby={`g-${group.id}`}
          className="[border-top:1px_solid_#d9d4e6] p-[40px_0]"
        >
          <div className="wrap flex flex-wrap gap-[32px]">
            <div className="flex max-w-[340px] [flex:1_1_260px] flex-col gap-[8px]">
              <h2 id={`g-${group.id}`} className="m-0 font-serif text-[30px] font-semibold">
                {group.title}
              </h2>
              <p className="m-0 text-[16px] text-[#5e5c6e]">{group.does}</p>
            </div>
            <div className="grid min-w-0 [flex:999_1_520px] grid-cols-[repeat(auto-fill,minmax(min(240px,100%),1fr))] gap-[14px]">
              {group.cards.map((card) => (
                <div key={card.tool.name} className="card flex flex-col gap-[12px] p-[22px]">
                  <div className="flex items-center gap-[12px]">
                    <Logo tool={card.tool} size={32} />
                    <h3 className="m-0 text-[18px] font-extrabold">{card.tool.name}</h3>
                  </div>
                  <p className="m-0 flex-1 text-[15px] text-[#5e5c6e]">{card.reads}</p>
                  <p className="m-0 text-[13px] font-bold text-[#3b426d]">{card.connect}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      ))}
      <section className="[border-top:1px_solid_#d9d4e6] p-[56px_0_88px]">
        <div className="wrap flex flex-wrap items-center justify-between gap-[24px]">
          <div className="flex max-w-[680px] flex-col gap-[8px]">
            <h2 className="m-0 font-serif text-[30px] font-semibold">Using another CRM?</h2>
            <p className="m-0 text-[17px] text-[#5e5c6e]">
              Tell us which one. Until it is connected, every brief and call summary can be copied into it.
            </p>
          </div>
          <a className="btn sec" href={CONTACT_HREF}>
            Ask for a CRM
          </a>
        </div>
      </section>
    </SiteShell>
  );
}
