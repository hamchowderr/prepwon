import { createHmac } from 'node:crypto';

import type { Agent } from '@mastra/core/agent';
import type { ControlDb } from '@prepwon/db';

import { draftFollowUpEmail } from './email.ts';
import type { FollowUpStore } from './store.ts';

/** The page link's token: an HMAC of org and booking, so nothing is stored and no other page's token works. */
export function followUpToken(secret: string, orgId: string, bookingId: string): string {
  return createHmac('sha256', secret).update(`follow-up:${orgId}:${bookingId}`).digest('base64url');
}

export interface EmailWriterDeps {
  control: ControlDb;
  emailAgent: Pick<Agent, 'generate'>;
  /** Signs the page links. */
  secret: string;
  /** The web app's address: the page lives there. */
  appUrl: string;
}

/** The prospect's link to a booking's page. It works for them once the rep makes it live. */
export const pageLink = ({ secret, appUrl }: Pick<EmailWriterDeps, 'secret' | 'appUrl'>, orgId: string, bookingId: string) =>
  `${appUrl}/f/${orgId}/${bookingId}?token=${followUpToken(secret, orgId, bookingId)}`;

/** The name a rep signs with; null when there is no rep or they never gave one. */
export async function signerName(control: ControlDb, userId: string | null): Promise<string | null> {
  const name = userId ? (await control.client.execute({ sql: 'SELECT name FROM auth_user WHERE id = ?', args: [userId] })).rows[0]?.name : null;
  return typeof name === 'string' && name.trim() ? name : null;
}

/**
 * Writes and saves the email that goes with a page already saved, so both wait
 * for the rep together. Signed by `userId`, else the rep whose calendar holds
 * the call, else the agency.
 */
export async function writeFollowUpEmail(deps: EmailWriterDeps, store: FollowUpStore, orgId: string, bookingId: string, userId: string | null): Promise<void> {
  const f = await store.read(bookingId);
  if (!f) throw new Error(`No page for ${bookingId}`);
  const signer = userId ?? (await store.rep(bookingId));
  const name = await signerName(deps.control, signer);
  const context = await store.emailContext(bookingId);
  const email = await draftFollowUpEmail(
    deps.emailAgent,
    { rep: name ?? f.page.from, agency: f.page.from, prospect: f.page.to, page: f.page, ...context },
    pageLink(deps, orgId, bookingId),
  );
  await store.saveEmail(bookingId, email);
}
