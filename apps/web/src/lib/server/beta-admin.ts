import { betaApprovedEmail, type SendMail } from "@prepwon/auth";
import { BETA_QUESTIONS, BetaError, type BetaPlace, type BetaSignup, type BetaStore } from "@prepwon/db";
import { NEXT_BATCH } from "@/lib/beta-waitlist";
import { companyWebsite } from "./setup";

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
  /** Starts reading a company's website, so setup is filled in when they arrive. */
  research?: (website: string) => Promise<unknown>;
}

export const isAdmin = (adminEmails: ReadonlySet<string>, email: string) => adminEmails.has(email.trim().toLowerCase());

const NOT_ADMIN = "Only a prepwon admin can change the waitlist.";

export interface WaitlistView {
  /** Everyone still waiting, by place in line. */
  waiting: BetaPlace[];
  approved: BetaSignup[];
  declined: BetaSignup[];
  /** Each email's beta form answers as one line, for people who gave any. */
  answers: Record<string, string>;
}

/** A sign-up's answers as one line, like "Automation & AI Agency · 6–20 Calls a Month · HubSpot"; empty when none. */
export function answersLine(signup: Pick<BetaSignup, "builds" | "calls" | "crm">): string {
  return [
    signup.builds && BETA_QUESTIONS.builds[signup.builds],
    signup.calls && `${BETA_QUESTIONS.calls[signup.calls]} Calls a Month`,
    signup.crm && (signup.crm === "none" ? "No CRM" : BETA_QUESTIONS.crm[signup.crm]),
  ]
    .filter(Boolean)
    .join(" · ");
}

export async function waitlistView(beta: BetaStore): Promise<WaitlistView> {
  const [waiting, approved, declined] = await Promise.all([beta.queue(), beta.list("approved"), beta.list("declined")]);
  const answers: Record<string, string> = {};
  for (const signup of [...waiting.map((w) => w.signup), ...approved, ...declined]) {
    const line = answersLine(signup);
    if (line) answers[signup.email] = line;
  }
  return { waiting, approved, declined, answers };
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
/** Approves one email and sends the sign-in link; returns the link when the email did not send. */
async function letIn(deps: BetaAdminDeps, admin: string, email: string): Promise<{ email: string; unsent: string | null }> {
  const signup = await deps.beta.approve(email, admin.trim().toLowerCase());
  const website = companyWebsite(signup.website, signup.email);
  if (website) await deps.research?.(website).catch((error: unknown) => console.warn(`[beta] ${website} was not read ahead`, error));
  const url = `${deps.baseURL}/sign-in?${new URLSearchParams({ email: signup.email }).toString()}`;
  try {
    await deps.sendMail(signup.email, betaApprovedEmail({ url }));
    return { email: signup.email, unsent: null };
  } catch (error) {
    console.error(`[beta] Approval email to ${signup.email} was not sent`, error);
    return { email: signup.email, unsent: url };
  }
}

export function approveSignup(deps: BetaAdminDeps, admin: string, email: string, add = false): Promise<AdminResult> {
  return guarded(deps, admin, async () => {
    if (add) await deps.beta.join(email);
    const done = await letIn(deps, admin, email);
    if (done.unsent) return { ok: true, message: `${done.email} can sign in now, but the email did not send. Send them ${done.unsent}` };
    return { ok: true, message: `${done.email} can sign in now. We emailed them the link.` };
  });
}

/** Lets in the next `count` people by place in line and emails each of them. */
export function letInNext(deps: BetaAdminDeps, admin: string, count = NEXT_BATCH): Promise<AdminResult> {
  return guarded(deps, admin, async () => {
    const next = (await deps.beta.queue()).slice(0, count);
    if (next.length === 0) return { ok: false, error: "Nobody is waiting." };
    const done = [];
    for (const { signup } of next) done.push(await letIn(deps, admin, signup.email));
    const unsent = done.filter((d) => d.unsent);
    const people = `${done.length} ${done.length === 1 ? "person" : "people"}`;
    if (unsent.length === 0) return { ok: true, message: `Let in ${people}. We emailed each of them the link.` };
    return {
      ok: true,
      message: `Let in ${people}. These emails did not send, so send the links yourself: ${unsent.map((d) => d.unsent).join(" ")}`,
    };
  });
}

export function declineSignup(deps: BetaAdminDeps, admin: string, email: string): Promise<AdminResult> {
  return guarded(deps, admin, async () => {
    const signup = await deps.beta.decline(email, admin.trim().toLowerCase());
    return { ok: true, message: `${signup.email} was declined. They get no email.` };
  });
}
