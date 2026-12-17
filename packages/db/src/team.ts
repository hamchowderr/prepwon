import { randomUUID } from 'node:crypto';

import type { Client } from '@libsql/client';

import type { OrgRole } from './control.ts';

/**
 * Who works in an organisation: members with a role, and invites by email.
 * An owner invites a teammate's email; when someone signs in with that email
 * (the emailed code proves it), `acceptInvites` makes them a member. Every
 * organisation keeps at least one owner.
 *
 * Members' emails and names come from Better Auth's `auth_user` table, which
 * lives in the same control database.
 */
export interface Member {
  userId: string;
  email: string;
  name: string;
  role: OrgRole;
  since: string;
}

export interface Invite {
  id: string;
  orgId: string;
  email: string;
  role: OrgRole;
  invitedBy: string;
  createdAt: string;
}

/** Invites stop working after this many days. */
export const INVITE_DAYS = 14;

export class TeamError extends Error {}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function teamStore(client: Client, now: () => Date = () => new Date()) {
  const cutoff = () => new Date(now().getTime() - INVITE_DAYS * 24 * 60 * 60 * 1000).toISOString();

  async function owners(orgId: string): Promise<number> {
    const { rows } = await client.execute({ sql: "SELECT COUNT(*) AS n FROM org_members WHERE org_id = ? AND role = 'owner'", args: [orgId] });
    return Number(rows[0]?.n ?? 0);
  }

  async function roleOf(orgId: string, userId: string): Promise<OrgRole | null> {
    const { rows } = await client.execute({ sql: 'SELECT role FROM org_members WHERE org_id = ? AND user_id = ?', args: [orgId, userId] });
    return (rows[0]?.role as OrgRole | undefined) ?? null;
  }

  return {
    async members(orgId: string): Promise<Member[]> {
      const { rows } = await client.execute({
        sql: `SELECT m.user_id, m.role, m.created_at, u.email, u.name FROM org_members m
              LEFT JOIN auth_user u ON u.id = m.user_id WHERE m.org_id = ? ORDER BY m.created_at, m.user_id`,
        args: [orgId],
      });
      return rows.map((r) => ({
        userId: String(r.user_id),
        email: r.email == null ? '' : String(r.email),
        name: r.name == null ? '' : String(r.name),
        role: r.role as OrgRole,
        since: String(r.created_at),
      }));
    },

    /** Pending invites that still work, newest first. */
    async invites(orgId: string): Promise<Invite[]> {
      const { rows } = await client.execute({
        sql: 'SELECT * FROM org_invites WHERE org_id = ? AND accepted_at IS NULL AND created_at >= ? ORDER BY created_at DESC',
        args: [orgId, cutoff()],
      });
      return rows.map((r) => ({
        id: String(r.id),
        orgId: String(r.org_id),
        email: String(r.email),
        role: r.role as OrgRole,
        invitedBy: String(r.invited_by),
        createdAt: String(r.created_at),
      }));
    },

    /**
     * Invites an email to the organisation. Inviting the same email again
     * renews the invite with the new role. Refuses someone already in it.
     */
    async invite(orgId: string, email: string, role: OrgRole, invitedBy: string): Promise<Invite> {
      const address = normalizeEmail(email);
      if (!EMAIL.test(address) || address.length > 254) throw new TeamError('Enter an email address, like sam@youragency.com.');
      const { rows: inOrg } = await client.execute({
        sql: 'SELECT 1 FROM org_members m JOIN auth_user u ON u.id = m.user_id WHERE m.org_id = ? AND lower(u.email) = ?',
        args: [orgId, address],
      });
      if (inOrg.length) throw new TeamError(`${address} is already on your team.`);
      const at = now().toISOString();
      const { rows: open } = await client.execute({
        sql: 'SELECT id FROM org_invites WHERE org_id = ? AND email = ? AND accepted_at IS NULL',
        args: [orgId, address],
      });
      const id = open[0] ? String(open[0].id) : randomUUID();
      if (open[0]) {
        await client.execute({ sql: 'UPDATE org_invites SET role = ?, invited_by = ?, created_at = ? WHERE id = ?', args: [role, invitedBy, at, id] });
      } else {
        await client.execute({
          sql: 'INSERT INTO org_invites (id, org_id, email, role, invited_by, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          args: [id, orgId, address, role, invitedBy, at],
        });
      }
      return { id, orgId, email: address, role, invitedBy, createdAt: at };
    },

    async revokeInvite(orgId: string, inviteId: string): Promise<void> {
      await client.execute({ sql: 'DELETE FROM org_invites WHERE id = ? AND org_id = ? AND accepted_at IS NULL', args: [inviteId, orgId] });
    },

    /**
     * Joins the user to every organisation with a working invite for their
     * email. Someone already in an organisation keeps their role. Returns the
     * organisation ids joined.
     */
    async acceptInvites(userId: string, email: string): Promise<string[]> {
      const { rows } = await client.execute({
        sql: 'SELECT id, org_id, role FROM org_invites WHERE email = ? AND accepted_at IS NULL AND created_at >= ?',
        args: [normalizeEmail(email), cutoff()],
      });
      const joined: string[] = [];
      for (const r of rows) {
        const at = now().toISOString();
        await client.batch(
          [
            {
              sql: 'INSERT INTO org_members (org_id, user_id, role, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (org_id, user_id) DO NOTHING',
              args: [String(r.org_id), userId, String(r.role), at],
            },
            { sql: 'UPDATE org_invites SET accepted_at = ? WHERE id = ?', args: [at, String(r.id)] },
          ],
          'write',
        );
        joined.push(String(r.org_id));
      }
      return joined;
    },

    /** Changes a member's role. The last owner stays an owner. */
    async setRole(orgId: string, userId: string, role: OrgRole): Promise<void> {
      const current = await roleOf(orgId, userId);
      if (!current) throw new TeamError('That person is not on your team.');
      if (current === 'owner' && role !== 'owner' && (await owners(orgId)) <= 1) throw new TeamError('Your company needs at least one owner.');
      await client.execute({ sql: 'UPDATE org_members SET role = ? WHERE org_id = ? AND user_id = ?', args: [role, orgId, userId] });
    },

    /** Removes a member. The last owner cannot be removed. */
    async removeMember(orgId: string, userId: string): Promise<void> {
      const current = await roleOf(orgId, userId);
      if (!current) return;
      if (current === 'owner' && (await owners(orgId)) <= 1) throw new TeamError('Your company needs at least one owner.');
      await client.execute({ sql: 'DELETE FROM org_members WHERE org_id = ? AND user_id = ?', args: [orgId, userId] });
    },
  };
}

export type TeamStore = ReturnType<typeof teamStore>;
