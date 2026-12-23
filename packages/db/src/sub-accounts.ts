import type { Client } from '@libsql/client';

/** The CRM sub-account an owner picked for a connection, by Composio's account id. A new connection starts without one. */
export function subAccountStore(db: Client) {
  return {
    async get(accountId: string): Promise<string | null> {
      const { rows } = await db.execute({ sql: 'SELECT sub_account_id FROM crm_sub_accounts WHERE account_id = ?', args: [accountId] });
      return rows[0] ? String(rows[0].sub_account_id) : null;
    },
    async set(accountId: string, subAccountId: string): Promise<void> {
      const at = new Date().toISOString();
      await db.execute({
        sql: `INSERT INTO crm_sub_accounts (account_id, sub_account_id, created_at, updated_at) VALUES (?, ?, ?, ?)
              ON CONFLICT (account_id) DO UPDATE SET sub_account_id = excluded.sub_account_id, updated_at = excluded.updated_at`,
        args: [accountId, subAccountId, at, at],
      });
    },
  };
}
