import { betaApprovedEmail, type SendMail } from "@prepwon/auth";
import { BetaError, type BetaSignup, type BetaStore } from "@prepwon/db";

/**
 * The beta waitlist as an admin runs it. Admins are the emails in
 * PREPWON_ADMIN_EMAILS; everyone else is refused before anything changes.
 */
export type AdminResult = { ok: true; message: string } | { ok: false; error: string };

export interface BetaAdminDeps {
  beta: BetaStore;
  sendMail: SendMail;
  baseURL: string;
  adminEmails: ReadonlySet<string>;
}

export const isAdmin = (adminEmails: ReadonlySet<string>, email: string) => adminEmails.has(email.trim().toLowerCase());

const NOT_ADMIN = "Only a prepwon admin can change the waitlist.";

export interface WaitlistView {
  waiting: BetaSignup[];
  approved: BetaSignup[];
  declined: BetaSignup[];
}

export async function waitlistView(beta: BetaStore): Promise<WaitlistView> {
  const [waiting, approved, declined] = await Promise.all([beta.list("waiting"), beta.list("approved"), beta.list("declined")]);
  return { waiting, approved, declined };
}

async function guarded(deps: BetaAdminDeps, admin: string, run: () => Promise<AdminResult>): Promise<AdminResult> {
  if (!isAdmin(deps.adminEmails, admin)) return { ok: false, error: NOT_ADMIN };
  try {
    return await run();
  } catch (error) {
    if (error instanceof BetaError) return { ok: false, error: error.message };
    throw error;
  }
}

/**
 * Lets an email in and emails them the sign-in link. `add` first puts an
 * email that never joined on the list, for someone the admin invites directly.
 * Approval stands even if the email fails; the message says so.
 */
export function approveSignup(deps: BetaAdminDeps, admin: string, email: string, add = false): Promise<AdminResult> {
  return guarded(deps, admin, async () => {
    if (add) await deps.beta.join(email);
    const signup = await deps.beta.approve(email, admin.trim().toLowerCase());
    const url = `${deps.baseURL}/sign-in?${new URLSearchParams({ email: signup.email }).toString()}`;
    try {
      await deps.sendMail(signup.email, betaApprovedEmail({ url }));
    } catch (error) {
      console.error(`[beta] Approval email to ${signup.email} was not sent`, error);
      return { ok: true, message: `${signup.email} can sign in now, but the email did not send. Send them ${url}` };
    }
    return { ok: true, message: `${signup.email} can sign in now. We emailed them the link.` };
  });
}

export function declineSignup(deps: BetaAdminDeps, admin: string, email: string): Promise<AdminResult> {
  return guarded(deps, admin, async () => {
    const signup = await deps.beta.decline(email, admin.trim().toLowerCase());
    return { ok: true, message: `${signup.email} was declined. They get no email.` };
  });
}
