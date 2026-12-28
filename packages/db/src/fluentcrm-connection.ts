import type { Client } from '@libsql/client';

export interface FluentCrmConnection {
  /** Where its REST API is, e.g. https://crm.example.com. */
  site: string;
  /** The WordPress sign-in, encrypted (`sealAccess` in @prepwon/crm). */
  access: string;
  connectedAt: string;
}

/** The company's own FluentCRM, in its own database. One per company. */
export function fluentCrmStore(db: Client, now: () => Date = () => new Date()) {
  return {
    async get(): Promise<FluentCrmConnection | null> {
      const r = (await db.execute('SELECT site, access, connected_at FROM fluentcrm_connection WHERE id = 1')).rows[0];
      return r ? { site: String(r.site), access: String(r.access), connectedAt: String(r.connected_at) } : null;
    },
    async save(site: string, access: string): Promise<void> {
      await db.execute({
        sql: `INSERT INTO fluentcrm_connection (id, site, access, connected_at) VALUES (1, ?, ?, ?)
              ON CONFLICT (id) DO UPDATE SET site = excluded.site, access = excluded.access, connected_at = excluded.connected_at`,
        args: [site, access, now().toISOString()],
      });
    },
    async remove(): Promise<void> {
      await db.execute('DELETE FROM fluentcrm_connection WHERE id = 1');
    },
  };
}
