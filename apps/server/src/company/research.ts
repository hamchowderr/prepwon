import type { Client } from '@libsql/client';

import type { CompanyDraft } from './profile.ts';

/** A read website is used again for this long; after that, starting it reads it again. */
export const FRESH_MS = 30 * 24 * 60 * 60_000;
/** A read with no answer after this long was cut short, by a restart for instance. */
export const STUCK_MS = 3 * 60_000;

export interface CompanyResearch {
  status: 'none' | 'reading' | 'ready' | 'failed';
  draft: CompanyDraft | null;
}

/**
 * What a company's website says it sells, read before the company has an
 * organisation, so setup opens filled in. Kept per website in the control
 * database: only what is public on the site.
 */
export function companyResearch(client: Client, draftCompany: (website: string) => Promise<CompanyDraft>, now: () => Date = () => new Date()) {
  const ago = (ms: number) => new Date(now().getTime() - ms).toISOString();

  async function get(website: string): Promise<CompanyResearch> {
    const row = (await client.execute({ sql: 'SELECT status, draft, started_at FROM company_research WHERE website = ?', args: [website] })).rows[0];
    if (!row) return { status: 'none', draft: null };
    if (row.status === 'reading' && String(row.started_at) < ago(STUCK_MS)) return { status: 'failed', draft: null };
    return { status: row.status as CompanyResearch['status'], draft: row.draft == null ? null : (JSON.parse(String(row.draft)) as CompanyDraft) };
  }

  async function read(website: string, startedAt: string): Promise<void> {
    let draft: CompanyDraft | null = null;
    try {
      draft = await draftCompany(website);
    } catch (error) {
      console.warn(`[COMPANY] research failed for ${website}: ${error instanceof Error ? error.message : String(error)}`);
    }
    // Only the newest read of a website writes its answer.
    await client.execute({
      sql: 'UPDATE company_research SET status = ?, draft = ? WHERE website = ? AND started_at = ?',
      args: [draft ? 'ready' : 'failed', draft && JSON.stringify(draft), website, startedAt],
    });
  }

  return {
    get,

    /** Starts reading a website, without waiting, unless it is being read or was read lately. One that failed is read again. */
    async start(website: string): Promise<CompanyResearch> {
      const at = now().toISOString();
      const { rowsAffected } = await client.execute({
        sql: `INSERT INTO company_research (website, status, started_at) VALUES (?1, 'reading', ?2)
              ON CONFLICT (website) DO UPDATE SET status = 'reading', draft = NULL, started_at = ?2
              WHERE status = 'failed' OR (status = 'reading' AND started_at < ?3) OR (status = 'ready' AND started_at < ?4)`,
        args: [website, at, ago(STUCK_MS), ago(FRESH_MS)],
      });
      if (rowsAffected) void read(website, at).catch((error: unknown) => console.error(`[COMPANY] research of ${website} was not saved`, error));
      return get(website);
    },
  };
}
