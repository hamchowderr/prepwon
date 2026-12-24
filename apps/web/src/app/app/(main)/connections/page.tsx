import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { subAccountStore } from "@prepwon/db";
import { CalendarAccounts, TeamCalendars } from "@/components/app/calendar-accounts";
import { ChatAccount } from "@/components/app/chat-accounts";
import { Chip, Logo, PageTitle, Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { FluentCrmForm } from "@/components/app/fluentcrm-form";
import { SubAccountPicker } from "@/components/app/sub-account-picker";
import { isPlatform } from "@/lib/calendars";
import { directory, openCard, PROVIDER_TOOLS } from "@/lib/connection-directory";
import { fluentCrmFailed } from "@/lib/fluentcrm-words";
import { loadCalendars } from "@/lib/server/calendars";
import { checkHighLevel, type ConnectionState, composioFromEnv, connectionStates, crmStates, type Provider } from "@/lib/server/connections";
import { fluentCrmState } from "@/lib/server/fluentcrm";
import { fluentCrmSetup } from "@/lib/server/fluentcrm-setup";
import { isChatPlatform, loadChatChannels } from "@/lib/server/notice-channels";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { teamView } from "@/lib/server/team";
import { cn } from "@/lib/utils";
import { connectTool, disconnectTool, pickSubAccount } from "./actions";
import { Directory } from "./directory";

export const metadata: Metadata = { title: "Connections" };
export const dynamic = "force-dynamic";

/** What each sign-in does for the company, what its sign-in page asks for, and what stops when it expires. */
const INFO: Record<Provider, { does: string; asks?: string; lost: string }> = {
  gohighlevel: {
    does: "Reads contacts and opportunities. Writes notes and stages you allow.",
    asks: "Leave the Agency Location ID box empty. If you connect several sub-accounts, you choose one here by name.",
    lost: "Reconnect to keep notes flowing.",
  },
  hubspot: { does: "Adds each report and your call notes to the matching contact, and a new contact when there is none.", lost: "Reconnect to keep notes flowing." },
  salesforce: { does: "Adds each report and your call notes to the matching contact or lead, and a new lead when there is none.", lost: "Reconnect to keep notes flowing." },
  fluentcrm: {
    does: "Adds each report and your call notes to the matching contact, and a new contact when there is none.",
    asks: "Enter the address of the WordPress site it's on, then approve Prepwon there as an administrator.",
    lost: "Reconnect to keep notes flowing.",
  },
  stripe: { does: "Makes a pay link for the services on each follow-up page. Payments go straight to your Stripe account.", lost: "Reconnect so new follow-up pages get a pay link." },
};

type Notice = { tone: "good" | "warn"; text: string };
/** Where Slack's sign-in comes back: `?slack=` from the API server. */
const SLACK_RESULT: Record<string, Notice> = {
  connected: { tone: "good", text: "Slack is connected. Your notices come to you there now." },
  expired: { tone: "warn", text: "That didn't work: the Slack sign-in took too long or was already used. Choose Connect Slack again." },
  unavailable: { tone: "warn", text: "Slack is not set up on this server yet." },
  failed: { tone: "warn", text: "That didn't work: the Slack sign-in did not finish. Try again in a moment." },
};
/** Where Discord's sign-in comes back: `?discord=` from the API server. */
const DISCORD_RESULT: Record<string, Notice> = {
  connected: { tone: "good", text: "Discord is connected. Your notices come to you there now." },
  expired: { tone: "warn", text: "That didn't work: the Discord sign-in took too long or was already used. Choose Connect Discord again." },
  unavailable: { tone: "warn", text: "Discord is not set up on this server yet." },
  blocked: { tone: "warn", text: "Discord blocked the message. Allow direct messages in your server's privacy settings, then connect again." },
  failed: { tone: "warn", text: "That didn't work: Prepwon must be in a Discord server you're in. Add it to one you manage, or ask its owner to connect first." },
};
const CHAT_RESULT: Record<string, Notice> = {
  removed: { tone: "good", text: "Disconnected. Your notices stay in the app." },
  failed: { tone: "warn", text: "That chat app could not be disconnected. Try again in a moment." },
};
const CALENDAR_RESULT: Record<string, Notice> = {
  removed: { tone: "good", text: "The calendar is disconnected. Its meetings no longer get a bot." },
  "not-removed": { tone: "warn", text: "That calendar could not be disconnected. Try again in a moment." },
  failed: { tone: "warn", text: "That didn't work: the calendar sign-in did not start. Try again in a moment." },
};
const PROVIDER_FAILED: Notice = {
  tone: "warn",
  text: "That didn't work: the connection service didn't answer. Try again in a minute; if it keeps failing, tell your Prepwon contact.",
};

const UNFINISHED: Notice = { tone: "warn", text: "That sign-in did not finish. Choose Connect again, and finish it in this browser." };

/** What a sign-in or a change that just came back did, in words. */
function noticeFor(params: Record<string, string | string[] | undefined>, states: ConnectionState[]): Notice | null {
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  if (one("slack")) return SLACK_RESULT[one("slack")] ?? SLACK_RESULT.failed!;
  if (one("discord")) return DISCORD_RESULT[one("discord")] ?? DISCORD_RESULT.failed!;
  if (one("chat")) return CHAT_RESULT[one("chat")] ?? null;
  if (one("calendar")) return CALENDAR_RESULT[one("calendar")] ?? null;
  // A member's refused change needs no notice: the page already says only owners connect tools.
  if (one("error") === "fluentcrm") return { tone: "warn", text: fluentCrmFailed(one("why")) };
  if (one("error") === "unfinished") return UNFINISHED;
  if (one("error")) return one("error") === "owner" ? null : PROVIDER_FAILED;
  const back = states.find((s) => s.provider === one("back"));
  if (!back) return null;
  const { name } = PROVIDER_TOOLS[back.provider];
  // The card itself says what is wrong and what to do.
  if ("problem" in back && back.problem) return null;
  return back.state === "connected" ? { tone: "good", text: `${name} is connected.` } : { tone: "warn", text: `The ${name} sign-in did not finish. Try again.` };
}

function Banner({ tone, children }: { tone: Notice["tone"] | "plain"; children: React.ReactNode }) {
  const look = { good: "bg-pw-good-bg text-pw-good", warn: "bg-pw-warn-bg text-pw-warn", plain: "bg-pw-panel text-pw-ink2" }[tone];
  return (
    <p role={tone === "warn" ? "alert" : "status"} className={cn("m-0 rounded-pw-10 px-4 py-3 text-sm font-semibold", look)}>
      {children}
    </p>
  );
}

/** What a finished sign-in that can't be used needs, in words. */
const PROBLEM = {
  choose: "You're signed in. Choose the sub-account Prepwon should use.",
  inactive: "GoHighLevel says this agency is not active. Reconnect and sign in to the agency you use now.",
  failed: "GoHighLevel did not answer. Reload the page to check again, or reconnect.",
  "no-answer": "Your site did not answer. Reload the page to check again.",
};

/** A tool the company signs in to once: what it does, and its button. */
function SignIn({ state, owner }: { state: ConnectionState; owner: boolean }) {
  const { does, asks, lost } = INFO[state.provider];
  const { name } = PROVIDER_TOOLS[state.provider];
  const connected = state.state === "connected";
  const linked = connected || state.state === "needs-attention";
  const problem = linked ? state.problem : undefined;
  const choices = (linked && state.choices) || [];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-pw-line px-4 py-4 sm:px-5">
      <div className="min-w-[14rem] flex-1 leading-snug">
        <p className="m-0 text-sm text-pw-ink2">{does}</p>
        {!linked && asks && <p className="m-0 mt-1 text-sm text-pw-ink2">{asks}</p>}
        {linked && (
          <p className={cn("m-0 mt-1 text-sm", connected ? "text-pw-ink3" : "font-semibold text-pw-warn")}>
            {connected
              ? `Connected ${new Date(state.since).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
              : problem
                ? PROBLEM[problem]
                : `The sign-in stopped working. ${lost}`}
          </p>
        )}
        {linked && state.site && (
          <p className="m-0 mt-1 text-sm text-pw-ink2">
            Site: <strong className="break-all text-pw-ink">{state.site.replace("https://", "")}</strong>
          </p>
        )}
        {linked && state.subAccount && (
          <p className="m-0 mt-1 text-sm text-pw-ink2">
            Sub-Account: <strong className="text-pw-ink">{state.subAccount.name}</strong>
          </p>
        )}
        {owner && choices.length > 1 && linked && (
          <div className="mt-3">
            <SubAccountPicker key={state.subAccount?.id ?? ""} action={pickSubAccount} choices={choices} current={state.subAccount?.id} />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {state.provider === "fluentcrm"
          ? !connected && <FluentCrmForm site={linked ? state.site : undefined} disabled={!owner} />
          : !connected &&
            problem !== "choose" && (
          <form action={connectTool}>
            <input type="hidden" name="provider" value={state.provider} />
            <button type="submit" className={primaryAction} disabled={!owner}>
              {linked ? "Reconnect" : `Connect ${name}`}
            </button>
          </form>
        )}
        {linked && (
          <form action={disconnectTool}>
            <input type="hidden" name="provider" value={state.provider} />
            <button type="submit" className={secondaryAction} disabled={!owner}>
              Disconnect
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Every tool the company can connect; `?open=` shows one of them, with its own way to connect. */
export default async function ConnectionsPage({ searchParams }: { searchParams: Search }) {
  const { org, user } = await requireOrg();
  const params = await searchParams;
  const setup = composioFromEnv();
  const cookie = (await headers()).get("cookie");
  const chosen = async (accountId: string) => subAccountStore(await (await services()).control.openOrgDb(org.id)).get(accountId);
  const [crm, fluentcrm, payments, loadedCalendars, loadedChat] = await Promise.all([
    crmStates(setup, org.id).then(async (loaded) => ({ ...loaded, states: await checkHighLevel(setup, org.id, loaded.states, chosen) })),
    fluentCrmSetup(org.id, user.id).then(fluentCrmState),
    connectionStates(setup, org.id, "payments"),
    loadCalendars(org.id, cookie),
    loadChatChannels(org.id, cookie),
  ]);
  const owner = org.role === "owner";
  const calendars = loadedCalendars && "view" in loadedCalendars ? loadedCalendars.view : null;
  const chat = loadedChat && "view" in loadedChat ? loadedChat.view : null;
  const crmList = [fluentcrm, ...crm.states];
  const states = [...crmList, ...payments.states];
  const groups = directory({ crm: crmList, payments: payments.states, calendars, chat });
  const card = openCard(params, groups);
  const errors = [
    crm.error ?? payments.error,
    loadedCalendars && "error" in loadedCalendars ? loadedCalendars.error : null,
    loadedChat && "error" in loadedChat ? loadedChat.error : null,
  ].filter(Boolean);
  const notice = noticeFor(params, states);
  const banners = (
    <>
      {errors.map((e) => (
        <Banner key={e} tone="warn">
          {e}
        </Banner>
      ))}
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
    </>
  );
  const frame = "flex flex-col gap-4 p-4 sm:px-5";

  if (!card) {
    return (
      <div className={frame}>
        <PageTitle title="Connections" lede="Connect the tools your team already uses." />
        {banners}
        {groups.length === 0 && errors.length === 0 && <Banner tone="plain">Connections are not set up on this server yet.</Banner>}
        <Directory groups={groups} />
      </div>
    );
  }

  const state = states.find((s) => s.provider === card.id);
  // Calendars and chat apps are a person's own; the rest belongs to the company, so only owners change it.
  const companyWide = !isPlatform(card.id) && !isChatPlatform(card.id);
  const team = owner && calendars && isPlatform(card.id) ? (await teamView((await services()).control, org.id)).members : [];
  return (
    <div className={cn(frame, "max-w-2xl")}>
      <Link href="/app/connections" className="inline-flex min-h-10 w-fit items-center gap-1.5 text-sm font-semibold text-pw-ink2 no-underline hover:text-pw-ink">
        <ArrowLeft size={16} aria-hidden />
        All Connections
      </Link>
      {banners}
      {!owner && companyWide && <Banner tone="plain">Only an owner of your company can connect or disconnect {card.name}.</Banner>}
      <Panel aria-labelledby="card-title">
        <div className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5">
          <Logo src={card.logo} alt="" />
          <h1 id="card-title" className="m-0 text-xl font-extrabold text-pw-ink">
            {card.name}
          </h1>
          <Chip tone={card.status.tone}>{card.status.label}</Chip>
        </div>
        {state ? (
          <SignIn state={state} owner={owner} />
        ) : isPlatform(card.id) ? (
          <div className="border-t border-pw-line">
            <CalendarAccounts view={calendars} from="connections" platform={card.id} />
          </div>
        ) : (
          isChatPlatform(card.id) &&
          chat && (
            <div className="border-t border-pw-line">
              <ChatAccount platform={card.id} view={chat} />
            </div>
          )
        )}
      </Panel>
      {calendars && team.some((m) => m.userId !== user.id) && (
        <Panel aria-labelledby="team-calendars">
          <PanelHead id="team-calendars" title="Team Calendars" />
          <TeamCalendars members={team} view={calendars} />
        </Panel>
      )}
    </div>
  );
}
