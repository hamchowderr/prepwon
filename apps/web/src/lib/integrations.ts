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
  telegram: tool("Telegram", "telegram.svg"),
  stripe: tool("Stripe", "stripe.svg"),
  zohoBookings: tool("Zoho Bookings", "zoho.svg"),
  acuity: tool("Acuity Scheduling", "acuity.png"),
  fluentbooking: tool("FluentBooking", "fluentbooking.svg"),
  calendly: tool("Calendly", "calendly.svg"),
  calcom: tool("Cal.com", "calcom.svg"),
  hubspotMeetings: tool("HubSpot Meetings", "hubspot.svg"),
  savvycal: tool("SavvyCal", "savvycal.svg"),
  tidycal: tool("TidyCal", "tidycal.svg"),
} as const;

/** The logo for each booking tool the booking link can read, by its id in `BOOKING_TOOLS`. */
export const BOOKING_TOOL_LOGOS: Record<string, Tool> = {
  fluentbooking: TOOLS.fluentbooking,
  calendly: TOOLS.calendly,
  gohighlevel: TOOLS.gohighlevel,
  calcom: TOOLS.calcom,
  acuity: TOOLS.acuity,
  hubspot: TOOLS.hubspotMeetings,
  zoho: TOOLS.zohoBookings,
  savvycal: TOOLS.savvycal,
  tidycal: TOOLS.tidycal,
};

/** The home page's "Works with the tools your team already uses" groups. */
export const TOOL_GROUPS: { title: string; does: string; tools: Tool[] }[] = [
  { title: "Calendars", does: "Sees each booked call", tools: [TOOLS.googleCalendar, TOOLS.outlookCalendar] },
  {
    title: "Meetings",
    does: "The notetaker joins",
    tools: [TOOLS.zoom, TOOLS.googleMeet, TOOLS.teams, TOOLS.webex],
  },
  {
    title: "CRMs",
    does: "Reads the contact, writes the note",
    tools: [TOOLS.fluentcrm, TOOLS.gohighlevel, TOOLS.hubspot, TOOLS.salesforce],
  },
  { title: "Team Chat", does: "Reports and summaries", tools: [TOOLS.slack, TOOLS.teams, TOOLS.telegram] },
];
