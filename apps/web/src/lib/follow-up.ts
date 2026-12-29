import type { BlockKey, Charge, Example, FollowUpPage, PageLook, ProspectBlocks } from "@prepwon/domain";

/** A booking's follow-up page as the API server returns it to the rep. */
export interface FollowUp {
  bookingId: string;
  status: "draft" | "published";
  page: FollowUpPage;
  publishedAt: string | null;
  acceptedAt: string | null;
  acceptedName: string | null;
  /** When the pay link was paid, as Stripe or the rep said. */
  paidAt: string | null;
  opens: number;
  lastOpenedAt: string | null;
  /** The pay link on the page: made in the org's Stripe, or pasted by the rep. */
  pay: { url: string; source: "stripe" | "rep"; linkId: string | null; amount: number | null; monthly: number | null } | null;
  /** The follow-up email draft; the rep sends it from their own mail. */
  email: { subject: string; body: string; writtenAt: string; to: string | null } | null;
}

/** Whether the org's Stripe makes pay links: off on this server, not connected, or connected. */
export type StripeState = "unavailable" | "not-connected" | "connected";

export type RepFollowUp = { followUp: FollowUp | null; url: string | null; stripe: StripeState; sources: { key: BlockKey; name: string; sources: string[] }[]; /** The example the page can show, until it is accepted. */ example: Example | null; payError?: string };

/** What the prospect's page receives. */
export type ProspectPage = Omit<FollowUpPage, "blocks" | "hidden"> & { blocks?: ProspectBlocks };

export type PublicFollowUp = { page: ProspectPage; look?: PageLook | null; acceptedAt: string | null; acceptedName: string | null; payUrl: string | null; charge?: Charge | null };
