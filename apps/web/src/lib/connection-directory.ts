import type { CalendarPlatform, CalendarsView } from "./calendars";
import { TOOLS, type Tool } from "./integrations";
import type { ConnectionState, Provider } from "./server/connections";
import type { ChatPlatform, ChatView } from "./server/notice-channels";

/**
 * The Connections page as a directory: every tool this server can connect,
 * grouped by what it does, each with its state. A tool the server cannot
 * connect is left out; one still being built is listed as Coming Soon.
 */
export type CardStatus = { tone: "good" | "warn" | "plain"; label: string };
export interface ConnectionCard {
  id: string;
  name: string;
  logo: string;
  status: CardStatus;
  /** Still being built: shown, but there is nothing to open. */
  soon?: true;
}
export interface ConnectionGroup {
  id: "calendar" | "payments" | "crm" | "channels";
  title: string;
  note?: string;
  cards: ConnectionCard[];
}

export const CONNECTED: CardStatus = { tone: "good", label: "Connected" };
export const ATTENTION: CardStatus = { tone: "warn", label: "Needs Attention" };
export const NOT_CONNECTED: CardStatus = { tone: "plain", label: "Not Connected" };

/** Discord on a server that does not run it: shown, with nothing to open. */
const DISCORD_SOON: ConnectionCard = { id: "discord", ...TOOLS.discord, status: { tone: "plain", label: "Coming Soon" }, soon: true };

export const CALENDAR_TOOLS: Record<CalendarPlatform, Tool> = { google_calendar: TOOLS.googleCalendar, microsoft_outlook: TOOLS.outlookCalendar };
export const CHAT_TOOLS: Record<ChatPlatform, Tool> = { slack: TOOLS.slack, teams: TOOLS.teams, telegram: TOOLS.telegram, discord: TOOLS.discord };
export const PROVIDER_TOOLS: Record<Provider, Tool> = {
  gohighlevel: TOOLS.gohighlevel,
  hubspot: TOOLS.hubspot,
  salesforce: TOOLS.salesforce,
  fluentcrm: TOOLS.fluentcrm,
  stripe: TOOLS.stripe,
};

export function providerStatus(state: ConnectionState): CardStatus {
  if (state.state === "connected") return CONNECTED;
  return state.state === "needs-attention" ? ATTENTION : NOT_CONNECTED;
}

function calendarStatus(view: CalendarsView, platform: CalendarPlatform): CardStatus {
  const mine = view.calendars.filter((c) => c.mine && c.platform === platform);
  if (mine.some((c) => c.status !== "connected")) return ATTENTION;
  return mine.length ? CONNECTED : NOT_CONNECTED;
}

export interface DirectoryInput {
  crm: ConnectionState[];
  payments: ConnectionState[];
  calendars: CalendarsView | null;
  chat: ChatView | null;
}

export function directory({ crm, payments, calendars, chat }: DirectoryInput): ConnectionGroup[] {
  const providers = (states: ConnectionState[]): ConnectionCard[] =>
    states.filter((s) => s.state !== "unavailable").map((s) => ({ id: s.provider, ...PROVIDER_TOOLS[s.provider], status: providerStatus(s) }));
  const groups: ConnectionGroup[] = [
    {
      id: "calendar",
      title: "Calendar",
      note: "Every sales call on it gets a report and a notetaker.",
      cards: (Object.keys(CALENDAR_TOOLS) as CalendarPlatform[])
        .filter((p) => calendars && (calendars.platforms.includes(p) || calendars.calendars.some((c) => c.mine && c.platform === p)))
        .map((p) => ({ id: p, ...CALENDAR_TOOLS[p], status: calendarStatus(calendars!, p) })),
    },
    { id: "payments", title: "Payments", cards: providers(payments) },
    { id: "crm", title: "CRM", cards: providers(crm) },
    {
      id: "channels",
      title: "Channels",
      cards: (Object.keys(CHAT_TOOLS) as ChatPlatform[])
        .filter((p) => chat && (chat.platforms.includes(p) || chat.channels.some((c) => c.platform === p)))
        .map((p) => ({ id: p, ...CHAT_TOOLS[p], status: chat!.channels.some((c) => c.platform === p) ? CONNECTED : NOT_CONNECTED })),
    },
  ];
  const channels = groups.at(-1)!;
  if (channels.cards.length && !channels.cards.some((c) => c.id === "discord")) channels.cards.push(DISCORD_SOON);
  return groups.filter((g) => g.cards.length > 0);
}

/**
 * The card the page opens: the one named in the address, else the one a
 * sign-in just came back from. Null shows the directory.
 */
export function openCard(params: Record<string, string | string[] | undefined>, groups: ConnectionGroup[]): ConnectionCard | null {
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const id = one("open") || (one("slack") && "slack") || (one("discord") && "discord") || one("error") || one("back");
  return groups.flatMap((g) => g.cards).find((c) => c.id === id && !c.soon) ?? null;
}
