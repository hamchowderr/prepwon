/** What a call row is called: the company the report found, the guest's own name, their website, or their email. */
export function callName(c: { company?: string | null; prospectName: string; email: string; website: string }): string {
  const company = c.company?.trim();
  if (company) return company;
  const person = personName(c.prospectName, c.email);
  if (person) return person;
  const host = hostOf(c.website);
  if (host) return host;
  return c.email || c.prospectName.trim() || "Unnamed Prospect";
}

/** The guest's own name, or null when the booking only repeats their email. */
export function personName(prospectName: string, email: string): string | null {
  const name = prospectName.trim();
  const local = email.split("@")[0]?.toLowerCase() ?? "";
  return name && !name.includes("@") && name.toLowerCase() !== local ? name : null;
}

function hostOf(url: string): string | null {
  if (!url) return null;
  try {
    return new URL(url.includes("://") ? url : `https://${url}`).hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

export type CallGroup = "upcoming" | "past" | "cancelled";

/** A teammate whose calendar holds the call. */
export interface CallOwner {
  name: string;
  /** The signed-in rep. */
  you: boolean;
}

/** How a call is recorded: by the meeting bot, on a rep's computer, or not at all. */
export type RecordBy = "bot" | "computer" | "off";

/** A call's meeting bot: joining, being set up, none, or failed; or the other way its rep chose to record it. */
export interface RowBot {
  state: "on" | "setup" | "none" | "failed" | Exclude<RecordBy, "bot">;
  joinAt: string | null;
}

export interface CallRowData {
  bookingId: string;
  name: string;
  email: string;
  startsAt: string | null;
  platform: string | null;
  group: CallGroup;
  /** Whose calendar it is on; empty when it is on none, or when nobody else is on the team. */
  owners: CallOwner[];
}

/** Whether a row is in the chosen group and matches the search text. */
export function callMatches(row: CallRowData, group: CallGroup, text: string): boolean {
  if (row.group !== group) return false;
  const q = text.trim().toLowerCase();
  return !q || `${row.name} ${row.email}`.toLowerCase().includes(q);
}
