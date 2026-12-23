import type { BookingMapping, BookingToolId } from "@prepwon/domain";

/**
 * How a booking tool gets connected: by the company's webhook address, by
 * signing in to it, or through the HubSpot sign-in the CRM uses.
 */
export type BookingSetup = "webhook" | "sign-in" | "crm";

/** Booking tools connected by sign-in, by the connection provider that reads them. */
const SIGN_IN: Partial<Record<BookingToolId, string>> = { acuity: "acuity_scheduling", zoho: "zoho_bookings" };

/** A tool already saved on the webhook stays there, whatever its usual way is. */
export function bookingSetup(tool: string, savedTool: string | null): BookingSetup {
  if (tool === savedTool) return "webhook";
  if (tool in SIGN_IN) return "sign-in";
  return tool === "hubspot" ? "crm" : "webhook";
}

/** The booking tools whose sign-in is among these connected providers. */
export function signedInTools(connected: string[]): string[] {
  return Object.entries(SIGN_IN).flatMap(([tool, provider]) => (connected.includes(provider) ? [tool] : []));
}

/** Whether any kept delivery could be read as a booking (or as a change to one). */
export function bookingsArrive(deliveries: { status: string }[]): boolean {
  return deliveries.some((d) => d.status !== "incomplete" && d.status !== "ignored");
}

/**
 * The tool whose setup the page opens on: the one a sign-in just came back
 * from, else the only one in use, else none (the list of tools).
 */
export function openTool(cameBackFrom: string, inUse: string[]): string | null {
  const back = Object.entries(SIGN_IN).find(([, provider]) => provider === cameBackFrom)?.[0];
  return back ?? (inUse.length === 1 ? inUse[0]! : null);
}

/**
 * What to save when an owner makes an address for a tool. A different tool
 * starts clean: the last one's mapping and signing secret would misread or
 * refuse its bookings.
 */
export function hookForTool(tool: string, saved: { tool: string | null; mapping: BookingMapping | null }): { tool: string; mapping: BookingMapping; signingSecret?: null } {
  return saved.tool === tool ? { tool, mapping: saved.mapping ?? {} } : { tool, mapping: {}, signingSecret: null };
}
