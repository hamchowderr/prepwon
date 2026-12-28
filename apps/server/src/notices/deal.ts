import type { Report } from '@prepwon/domain';

type Row = Record<string, unknown>;

/** What a notice calls the business: its report's name for it, else the prospect. Needs `report`, `payload` and `prospect_email`. */
export function companyOf(r: Row): string {
  const report = typeof r.report === 'string' ? (JSON.parse(r.report) as Partial<Report>) : null;
  return report?.company?.name || (JSON.parse(String(r.payload)) as { prospectName?: string }).prospectName || String(r.prospect_email ?? 'A prospect');
}

/** The person who last recorded the deal's outcome, else the call's rep. */
export async function holderOf(updatedBy: unknown, rep: () => Promise<string | null>): Promise<string | null> {
  return typeof updatedBy === 'string' && updatedBy !== 'prospect' ? updatedBy : rep();
}
