/** What a call row is called: the company the report found, the guest's own name, their website, or their email. */
export function callName(c: { company?: string | null; prospectName: string; email: string; website: string }): string {
  const company = c.company?.trim();
  if (company) return company;
  const name = c.prospectName.trim();
  const local = c.email.split("@")[0]?.toLowerCase() ?? "";
  if (name && !name.includes("@") && name.toLowerCase() !== local) return name;
  const host = hostOf(c.website);
  if (host) return host;
  return c.email || name || "Unnamed Prospect";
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

/** A call's meeting bot: joining, being set up, none, or failed. */
export interface RowBot {
  state: "on" | "setup" | "none" | "failed";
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
