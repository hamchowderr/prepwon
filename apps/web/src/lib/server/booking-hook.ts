import { BOOKING_FIELDS, BOOKING_TOOLS, type BookingField, type BookingMapping, type DeliveryField } from "@prepwon/domain";
import { apiBase, forward } from "./api";

type Env = Record<string, string | undefined>;

/**
 * A company's booking webhook: the tool it picked, how that tool's delivery
 * maps onto a booking, and the last few deliveries (Send A Test reads the
 * newest). The API server keeps all of it in the company's own database.
 */
export interface HookDelivery {
  id: number;
  receivedAt: string;
  status: "booked" | "repeated" | "incomplete" | "moved" | "cancelled" | "ignored";
  bookingId: string | null;
  missing: BookingField[];
  fields: DeliveryField[];
  guess: BookingMapping;
}
export interface HookView {
  tool: string | null;
  mapping: BookingMapping | null;
  /** Whether the tool's signing secret is saved, so its deliveries are checked. */
  signed: boolean;
  deliveries: HookDelivery[];
}

/** The address a booking tool posts to. The secret is in it, so it is shown once. */
export function webhookAddress(orgId: string, secret: string, env: Env = process.env): string | null {
  const base = apiBase(env);
  return base ? `${base}/orgs/${orgId}/bookings?key=${encodeURIComponent(secret)}` : null;
}

/** The company's webhook as the API server reports it, or an error to show. */
export async function loadHook(
  orgId: string,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<{ view: HookView } | { error: string }> {
  const res = await forward(`/orgs/${orgId}/booking-hook`, { cookie }, env, fetcher);
  if (!res.ok) return { error: await message(res, "The booking webhook could not be read. Try again in a moment.") };
  return { view: (await res.json()) as HookView };
}

export interface HookChange {
  tool: string;
  mapping: BookingMapping;
  /** Left out keeps the saved secret; null clears it. */
  signingSecret?: string | null;
}

/**
 * The tool, mapping and signing secret from the webhook form: `tool`, one
 * `map_<field>` per booking field, and `signing_secret` (blank keeps the saved one).
 */
export function hookFromForm(form: FormData): HookChange | { error: string } {
  const tool = String(form.get("tool") ?? "");
  if (!BOOKING_TOOLS.some((t) => t.id === tool)) return { error: "Pick the booking tool you use." };
  const mapping: BookingMapping = {};
  for (const field of BOOKING_FIELDS) {
    const path = String(form.get(`map_${field}`) ?? "").trim();
    if (path) mapping[field] = path;
  }
  const secret = String(form.get("signing_secret") ?? "").trim();
  if (secret && secret.length < 8) return { error: "That signing secret looks too short. Copy the whole secret from your booking tool." };
  return { tool, mapping, ...(secret && { signingSecret: secret }) };
}

/** Saves the tool and mapping; the server re-reads the newest delivery with it. */
export async function saveHook(
  orgId: string,
  cookie: string | null,
  hook: HookChange,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<{ view: HookView } | { error: string }> {
  const res = await forward(`/orgs/${orgId}/booking-hook`, { method: "PUT", cookie, body: JSON.stringify(hook) }, env, fetcher);
  if (!res.ok) return { error: await message(res, "The mapping was not saved. Try again in a moment.") };
  return { view: (await res.json()) as HookView };
}

async function message(res: Response, fallback: string): Promise<string> {
  if (res.status === 403) return "Only an owner of your company can change the booking webhook.";
  try {
    const body = (await res.json()) as { message?: unknown };
    if (typeof body.message === "string" && res.status >= 500) return body.message;
  } catch {
    // Not JSON: use the fallback.
  }
  return fallback;
}
