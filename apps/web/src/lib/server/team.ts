import { inviteEmail, type SendMail } from "@prepwon/auth";
import { type ControlDb, type Member, type OrgRole, type Invite, TeamError, teamStore, type UserOrg } from "@prepwon/db";
import { pickOrg } from "./setup";

/**
 * Members and invites of the signed-in user's organisation. Only an owner
 * invites, changes roles or removes people; every member can see the team.
 */

/** The cookie that remembers which organisation a person in several last opened. */
export const ORG_COOKIE = "pw_org";

export type TeamResult = { ok: true; message?: string } | { ok: false; error: string };

const OWNER_ONLY = "Only an owner can change the team.";

/**
 * Joins the user to any organisation that invited their email, then returns
 * all their organisations and the one to open.
 */
export async function orgsForSignedIn(
  control: ControlDb,
  user: { id: string; email: string },
  preferred?: string | null,
): Promise<{ orgs: UserOrg[]; org: UserOrg | null }> {
  // Every page asks, and an invite is rare: read both at once, and again only after joining.
  const [joined, before] = await Promise.all([teamStore(control.client).acceptInvites(user.id, user.email), control.orgsForUser(user.id)]);
  const orgs = joined.length > 0 ? await control.orgsForUser(user.id) : before;
  return { orgs, org: pickOrg(orgs, preferred) };
}

export async function teamView(control: ControlDb, orgId: string): Promise<{ members: Member[]; invites: Invite[] }> {
  const team = teamStore(control.client);
  const [members, invites] = await Promise.all([team.members(orgId), team.invites(orgId)]);
  return { members, invites };
}

const isRole = (value: string): value is OrgRole => value === "owner" || value === "member";

async function asOwner(org: UserOrg, run: () => Promise<TeamResult>): Promise<TeamResult> {
  if (org.role !== "owner") return { ok: false, error: OWNER_ONLY };
  try {
    return await run();
  } catch (error) {
    if (error instanceof TeamError) return { ok: false, error: error.message };
    throw error;
  }
}

/** Saves the invite and emails it. The link signs the person in with that same email. */
export function inviteTeammate(
  deps: { control: ControlDb; sendMail: SendMail; baseURL: string },
  org: UserOrg,
  inviter: { id: string; name: string; email: string },
  email: string,
  role: string,
): Promise<TeamResult> {
  return asOwner(org, async () => {
    if (!isRole(role)) return { ok: false, error: "Pick Owner or Member." };
    const invite = await teamStore(deps.control.client).invite(org.id, email, role, inviter.id);
    const url = `${deps.baseURL}/sign-in?${new URLSearchParams({ email: invite.email }).toString()}`;
    await deps.sendMail(invite.email, inviteEmail({ inviter: inviter.name || inviter.email, company: org.name, url }));
    return { ok: true, message: `Invite sent to ${invite.email}.` };
  });
}

export function revokeInvite(control: ControlDb, org: UserOrg, inviteId: string): Promise<TeamResult> {
  return asOwner(org, async () => {
    await teamStore(control.client).revokeInvite(org.id, inviteId);
    return { ok: true };
  });
}

export function changeRole(control: ControlDb, org: UserOrg, userId: string, role: string): Promise<TeamResult> {
  return asOwner(org, async () => {
    if (!isRole(role)) return { ok: false, error: "Pick Owner or Member." };
    await teamStore(control.client).setRole(org.id, userId, role);
    return { ok: true };
  });
}

export function removeMember(control: ControlDb, org: UserOrg, userId: string): Promise<TeamResult> {
  return asOwner(org, async () => {
    await teamStore(control.client).removeMember(org.id, userId);
    return { ok: true };
  });
}
