/** Tools prepwon connects to, with the logo file served from /public/logos. */
export type Tool = { name: string; logo: string };

const tool = (name: string, file: string): Tool => ({ name, logo: `/logos/${file}` });

export const TOOLS = {
  googleCalendar: tool("Google Calendar", "google-calendar.svg"),
  outlookCalendar: tool("Outlook Calendar", "outlook-calendar.svg"),
  zoom: tool("Zoom", "zoom.svg"),
  googleMeet: tool("Google Meet", "google-meet.svg"),
  teams: tool("Microsoft Teams", "microsoft-teams.svg"),
  webex: tool("Webex", "webex.svg"),
  fluentcrm: tool("FluentCRM", "fluentcrm.svg"),
  gohighlevel: tool("GoHighLevel", "gohighlevel.png"),
  hubspot: tool("HubSpot", "hubspot.svg"),
  salesforce: tool("Salesforce", "salesforce.svg"),
  slack: tool("Slack", "slack.svg"),
  discord: tool("Discord", "discord.svg"),
  telegram: tool("Telegram", "telegram.svg"),
  stripe: tool("Stripe", "stripe.svg"),
} as const;
