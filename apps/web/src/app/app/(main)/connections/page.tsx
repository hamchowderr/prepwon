import type { Metadata } from "next";
import { Chip, Logo, PageTitle, Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { BOOKING_TOOLS, bookingToolName } from "@prepwon/domain";
import { BOOKING_TOOL_LOGOS, TOOLS, type Tool } from "@/lib/integrations";
import { connectedLabel, openSection } from "@/lib/connection-sections";
import { type ConnectionState, composioFromEnv, connectionStates, crmStates, type Provider } from "@/lib/server/connections";
import { headers } from "next/headers";
import { apiBase } from "@/lib/server/api";
import { loadHook } from "@/lib/server/booking-hook";
import { loadCalendars } from "@/lib/server/calendars";
import { CalendarAccounts } from "@/components/app/calendar-accounts";
import { ChatAccounts } from "@/components/app/chat-accounts";
import { loadChatChannels } from "@/lib/server/notice-channels";
import { requireOrg } from "@/lib/server/session";
import { connectTool, disconnectTool } from "./actions";
import { BookingWebhook } from "./booking-webhook";
import { ConnectionSections } from "./connection-sections";

const MEETING_APPS = [TOOLS.zoom, TOOLS.googleMeet, TOOLS.teams, TOOLS.webex];

export const metadata: Metadata = { title: "Connections" };
export const dynamic = "force-dynamic";

const INFO: Record<Provider, { tool: Tool; does: string; lost: string }> = {
  gohighlevel: {
    tool: TOOLS.gohighlevel,
    does: "Reads contacts, opportunities and booking answers. Writes notes and stages you allow.",
    lost: "Reconnect to keep notes flowing.",
  },
  hubspot: {
    tool: TOOLS.hubspot,
    does: "Contacts, notes, deals and meetings. Calls booked through your HubSpot Meetings links get reports too.",
    lost: "Reconnect to keep notes flowing.",
  },
  salesforce: { tool: TOOLS.salesforce, does: "Adds each report and your call notes to the matching contact or lead, and a new lead when there is none.", lost: "Reconnect to keep notes flowing." },
  stripe: {
    tool: TOOLS.stripe,
    does: "Makes a pay link for the services on each follow-up page. Payments go straight to your Stripe account.",
    lost: "Reconnect so new follow-up pages get a pay link.",
  },
  acuity_scheduling: {
    tool: TOOLS.acuity,
    does: "Reads new, moved and cancelled appointments every 10 minutes, with the intake form answers. Changes nothing in Acuity.",
    lost: "Reconnect so new appointments keep getting reports.",
  },
  zoho_bookings: {
    tool: TOOLS.zohoBookings,
    does: "Reads new, moved and cancelled appointments every 10 minutes, with the booking form answers. Changes nothing in Zoho.",
    lost: "Reconnect so new appointments keep getting reports.",
  },
};

type Notice = { tone: "good" | "warn"; text: string };
/** Where Slack's sign-in comes back: `?slack=` from the API server. */
const SLACK_RESULT: Record<string, Notice> = {
  connected: { tone: "good", text: "Slack is connected. Your notices come to you there now." },
  no_member: { tone: "warn", text: "That didn't work: nobody in that Slack workspace uses your sign-in email. Connect the workspace where you use it." },
  expired: { tone: "warn", text: "That didn't work: the Slack sign-in took too long or was already used. Choose Connect Slack again." },
  unavailable: { tone: "warn", text: "Slack is not set up on this server yet." },
  failed: { tone: "warn", text: "That didn't work: the Slack sign-in did not finish. Try again in a moment." },
};
const CHAT_REMOVED: Notice = { tone: "good", text: "Disconnected. Your notices stay in the app." };
const CHAT_FAILED: Notice = { tone: "warn", text: "That chat app could not be disconnected. Try again in a moment." };

const NOT_SET_UP = "Not set up on this server yet";

type Search = Promise<Record<string, string | string[] | undefined>>;

function Row({
  tool,
  chip,
  does,
  account,
  actions,
}: {
  tool: Tool;
  chip: React.ReactNode;
  does: string;
  account?: string;
  actions: React.ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-pw-line px-5 py-4 first:border-t-0">
      <Logo src={tool.logo} alt="" />
      <div className="min-w-[14rem] flex-1 leading-snug">
        <p className="m-0 flex flex-wrap items-center gap-2">
          <span className="font-bold text-pw-ink">{tool.name}</span>
          {chip}
        </p>
        <p className="m-0 text-sm text-pw-ink2">{does}</p>
        {account && <p className="m-0 text-xs text-pw-ink3">{account}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </li>
  );
}

function ComingNext({ tool, does }: { tool: Tool; does: string }) {
  return (
    <Row
      tool={tool}
      chip={<Chip>Not Connected</Chip>}
      does={does}
      actions={
        <button type="button" disabled className={secondaryAction}>
          Coming Next
        </button>
      }
    />
  );
}

function ConnectionRow({ state, owner }: { state: ConnectionState; owner: boolean }) {
  const { tool, does, lost } = INFO[state.provider];
  const signIn = `Sign in with ${tool.name}`;
  if (state.state === "unavailable") {
    return (
      <Row
        tool={tool}
        chip={<Chip>Not Connected</Chip>}
        does={does}
        actions={
          <span className="flex flex-col items-end gap-1">
            <button type="button" disabled className={secondaryAction}>
              {signIn}
            </button>
            <span className="text-xs text-pw-ink3">{NOT_SET_UP}</span>
          </span>
        }
      />
    );
  }
  const provider = <input type="hidden" name="provider" value={state.provider} />;
  if (state.state === "not-connected") {
    return (
      <Row
        tool={tool}
        chip={<Chip>Not Connected</Chip>}
        does={does}
        account={`Sign in with your ${tool.name} account. You can disconnect any time.`}
        actions={
          <form action={connectTool}>
            {provider}
            <button type="submit" className={primaryAction} disabled={!owner}>
              {signIn}
            </button>
          </form>
        }
      />
    );
  }
  const since = new Date(state.since).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const connected = state.state === "connected";
  return (
    <Row
      tool={tool}
      chip={connected ? <Chip tone="good">Connected</Chip> : <Chip tone="warn">Needs Attention</Chip>}
      does={does}
      account={
        connected
          ? `Connected for your whole company since ${since}.`
          : `The sign-in stopped working (${state.status.toLowerCase()}). ${lost}`
      }
      actions={
        <>
          {!connected && (
            <form action={connectTool}>
              {provider}
              <button type="submit" className={primaryAction} disabled={!owner}>
                Reconnect
              </button>
            </form>
          )}
          <form action={disconnectTool}>
            {provider}
            <button type="submit" className={secondaryAction} disabled={!owner}>
              Disconnect
            </button>
          </form>
        </>
      }
    />
  );
}

/** What Prepwon connects to, and which of them this company has connected (Crm.html, LaunchBot.html). */
export default async function ConnectionsPage({ searchParams }: { searchParams: Search }) {
  const { org } = await requireOrg();
  const params = await searchParams;
  const setup = composioFromEnv();
  const ready = apiBase() !== null;
  const cookie = (await headers()).get("cookie");
  const [{ states, error }, payments, scheduling, hook, calendars, chat] = await Promise.all([
    crmStates(setup, org.id),
    connectionStates(setup, org.id, "payments"),
    connectionStates(setup, org.id, "scheduling"),
    ready ? loadHook(org.id, cookie) : Promise.resolve(null),
    loadCalendars(org.id, cookie),
    loadChatChannels(org.id, cookie),
  ]);
  const connectedCount = states.filter((s) => s.state === "connected").length;
  const hookView = hook && "view" in hook ? hook.view : null;
  const bookingCount = (hookView?.tool ? 1 : 0) + scheduling.states.filter((s) => s.state === "connected").length;
  const calendarView = calendars && "view" in calendars ? calendars.view : null;
  const calendarCount = calendarView?.calendars.filter((c) => c.status === "connected").length ?? 0;
  const chatView = chat && "view" in chat ? chat.view : null;
  const failed = typeof params.error === "string" ? params.error : "";
  const back = typeof params.back === "string" ? params.back : "";
  const owner = org.role === "owner";
  const chatNotice =
    typeof params.slack === "string" ? (SLACK_RESULT[params.slack] ?? SLACK_RESULT.failed!) : params.chat === "removed" ? CHAT_REMOVED : params.chat === "failed" ? CHAT_FAILED : null;

  return (
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
      <PageTitle
        title="Connections"
        lede="Connect the tools your team already uses, each with its own sign-in. Every report, call and outcome lands on the right contact."
      />
      {!owner && (
        <p role="status" className="m-0 rounded-pw-10 bg-pw-panel px-4 py-3 text-sm font-semibold text-pw-ink2">
          Only an owner of your company can connect or disconnect tools. You can see what is connected.
        </p>
      )}
      {(error || payments.error || scheduling.error || (failed && failed !== "owner")) && (
        <p role="alert" className="m-0 rounded-pw-10 bg-pw-warn-bg px-4 py-3 text-sm font-semibold text-pw-warn">
          {error ?? payments.error ?? scheduling.error ??
            "That didn't work: the connection service didn't answer. Try again in a minute; if it keeps failing, tell your Prepwon contact."}
        </p>
      )}
      {params.calendar === "failed" && (
        <p role="alert" className="m-0 rounded-pw-10 bg-pw-warn-bg px-4 py-3 text-sm font-semibold text-pw-warn">
          That didn&apos;t work: the calendar sign-in did not start. Try again in a moment.
        </p>
      )}
      {chatNotice && (
        <p
          role={chatNotice.tone === "good" ? "status" : "alert"}
          className={`m-0 rounded-pw-10 px-4 py-3 text-sm font-semibold ${chatNotice.tone === "good" ? "bg-pw-good-bg text-pw-good" : "bg-pw-warn-bg text-pw-warn"}`}
        >
          {chatNotice.text}
        </p>
      )}
      {back && !failed && (
        <p role="status" className="m-0 rounded-pw-10 bg-pw-good-bg px-4 py-3 text-sm font-semibold text-pw-good">
          You&apos;re back from signing in. The list below shows what is connected now.
        </p>
      )}

      <ConnectionSections
        initial={openSection(params)}
        sections={[
          {
            id: "booking",
            title: "Booking Tools",
            status: hookView?.tool ? `${bookingToolName(hookView.tool) ?? "Booking Tool"} · ${connectedLabel(bookingCount)}` : connectedLabel(bookingCount),
            content: (
              <>
                <BookingWebhook owner={owner} ready={ready} view={hookView} error={hook && "error" in hook ? hook.error : null} />
                <Panel aria-labelledby="tools-title">
                  <PanelHead id="tools-title" title="Or Sign In To Your Booking Tool" aside="One sign-in for the whole company" />
                  <ul className="m-0 list-none p-0">
                    {scheduling.states.map((s) => (
                      <ConnectionRow key={s.provider} state={s} owner={owner} />
                    ))}
                  </ul>
                </Panel>
                <Panel aria-labelledby="works-title">
                  <PanelHead id="works-title" title="Booking Tools That Work" />
                  <ul className="m-0 grid list-none grid-cols-1 gap-3 px-5 pb-5 min-[420px]:grid-cols-3">
                    {BOOKING_TOOLS.filter((t) => BOOKING_TOOL_LOGOS[t.id]).map((t) => (
                      <li key={t.id} className="flex min-w-0 items-center gap-2 text-sm text-pw-ink">
                        <Logo src={BOOKING_TOOL_LOGOS[t.id]!.logo} alt="" />
                        <span className="min-w-0 truncate">{t.name}</span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              </>
            ),
          },
          {
            id: "crm",
            title: "CRM",
            status: connectedLabel(connectedCount),
            attention: states.some((s) => s.state === "needs-attention"),
            content: (
              <Panel aria-labelledby="crm-title">
                <PanelHead id="crm-title" title="CRM" aside="One sign-in for the whole company" />
                <ul className="m-0 list-none p-0">
                  {states.map((s) => (
                    <ConnectionRow key={s.provider} state={s} owner={owner} />
                  ))}
                  <ComingNext
                    tool={TOOLS.fluentcrm}
                    does="Contacts, tags, notes and form answers. Asks for your WordPress site address and an application password."
                  />
                </ul>
              </Panel>
            ),
          },
          {
            id: "calendar",
            title: "Calendar",
            status: connectedLabel(calendarCount),
            content: (
              <Panel aria-labelledby="cal-title">
                <PanelHead id="cal-title" title="Calendar" aside="Each rep connects their own" />
                <CalendarAccounts view={calendarView} from="connections" />
              </Panel>
            ),
          },
          {
            id: "notices",
            title: "Notices",
            status: connectedLabel(chatView?.channels.length ?? 0),
            content: (
              <Panel aria-labelledby="msg-title">
                <PanelHead id="msg-title" title="Notices" aside="Each rep connects their own" />
                <ChatAccounts view={chatView} />
              </Panel>
            ),
          },
          {
            id: "payments",
            title: "Payments",
            status: connectedLabel(payments.states.filter((s) => s.state === "connected").length),
            attention: payments.states.some((s) => s.state === "needs-attention"),
            content: (
              <Panel aria-labelledby="pay-title">
                <PanelHead id="pay-title" title="Payments" aside="One sign-in for the whole company" />
                <ul className="m-0 list-none p-0">
                  {payments.states.map((s) => (
                    <ConnectionRow key={s.provider} state={s} owner={owner} />
                  ))}
                </ul>
              </Panel>
            ),
          },
          {
            id: "meetings",
            title: "Meetings",
            status: `${MEETING_APPS.length} Apps Supported`,
            content: (
              <Panel aria-labelledby="meet-title">
                <PanelHead id="meet-title" title="Meetings" aside="Included in your plan" />
                <p className="m-0 px-5 text-sm text-pw-ink2">The meeting bot joins calls on these apps by their meeting link.</p>
                <ul className="m-0 grid list-none grid-cols-1 gap-3 px-5 py-4 min-[420px]:grid-cols-2">
                  {MEETING_APPS.map((t) => (
                    <li key={t.name} className="flex items-center gap-2 text-sm text-pw-ink">
                      <Logo src={t.logo} alt="" />
                      {t.name}
                    </li>
                  ))}
                </ul>
              </Panel>
            ),
          },
        ]}
      />
    </div>
  );
}
