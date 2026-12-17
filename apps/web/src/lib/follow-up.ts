import type { FollowUpPage } from "@prepwon/domain";

/** A booking's follow-up page as the API server returns it to the rep. */
export interface FollowUp {
  bookingId: string;
  status: "draft" | "published";
  page: FollowUpPage;
  publishedAt: string | null;
  acceptedAt: string | null;
  acceptedName: string | null;
  opens: number;
  lastOpenedAt: string | null;
}

export type RepFollowUp = { followUp: FollowUp | null; url: string | null };

/** What the prospect's page receives. */
export type PublicFollowUp = { page: FollowUpPage; acceptedAt: string | null; acceptedName: string | null };
