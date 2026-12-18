/** The sections of the Connections page, in order. */
export const SECTIONS = ["booking", "crm", "calendar", "notices", "payments", "meetings"] as const;
export type SectionId = (typeof SECTIONS)[number];

const PROVIDER_SECTION: Record<string, SectionId> = {
  acuity_scheduling: "booking",
  zoho_bookings: "booking",
  gohighlevel: "crm",
  hubspot: "crm",
  salesforce: "crm",
  stripe: "payments",
};

/** The section a connected tool is listed in. */
export function providerSection(provider: string): SectionId {
  return PROVIDER_SECTION[provider] ?? "booking";
}

/**
 * Which section the page opens on: the one named in the address, else the one
 * a sign-in or a change just came back from, else Booking Tools.
 */
export function openSection(params: Record<string, string | string[] | undefined>): SectionId {
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const named = one("section");
  if ((SECTIONS as readonly string[]).includes(named)) return named as SectionId;
  if (one("slack") || one("chat")) return "notices";
  if (one("calendar")) return "calendar";
  const provider = PROVIDER_SECTION[one("error")] ?? PROVIDER_SECTION[one("back")];
  return provider ?? "booking";
}

/** "2 Connected", "1 Connected" or "Not Connected". */
export function connectedLabel(count: number): string {
  return count > 0 ? `${count} Connected` : "Not Connected";
}
