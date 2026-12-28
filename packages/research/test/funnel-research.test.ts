import { describe, expect, it, vi } from 'vitest';

import type { Page, SearchOptions } from '../src/fixed/sources.ts';
import { findCandidates, funnelResearch } from '../src/funnel-research.ts';

const page = (markdown: string): Page => ({ url: 'https://example.com/benchmarks', title: 'Benchmarks', markdown });
const search = (pages: Page[]) => vi.fn(async (_query: string, _options: SearchOptions) => pages);

describe('findCandidates', () => {
  it('keeps the sentences that give a figure for the field, with their page', async () => {
    const found = await findCandidates('HVAC', search([page('Our story began in 2009. The average [cost per lead](https://x.test/a) is **$128**. Call us today!')]));
    expect(found.filter((c) => c.field === 'Cost per lead')).toEqual([{ field: 'Cost per lead', sentence: 'The average cost per lead is $128.', url: 'https://example.com/benchmarks' }]);
    expect(found.filter((c) => c.field === 'Showed')).toEqual([]);
  });

  it('reads table rows, and lists a repeated sentence once', async () => {
    const found = await findCandidates('Dental', search([page('| No-show rate | 7% |\n| No-show rate | 7% |')]));
    expect(found.filter((c) => c.field === 'Showed').map((c) => c.sentence)).toEqual(['No-show rate 7%']);
  });

  it('searches once per field, with the industry in each search', async () => {
    const s = search([]);
    await findCandidates('Pest Control', s);
    expect(s).toHaveBeenCalledTimes(12);
    for (const [query] of s.mock.calls) expect(query).toMatch(/^Pest Control /);
  });
});

describe('funnelResearch', () => {
  it('prints what the library holds, what is due again, and the candidates', async () => {
    const text = await funnelResearch('hvac', search([page('The average cost per lead is $128.')]), 2026);
    expect(text).toContain('booked: 0.38 (Calls to HVAC businesses; ServiceTitan 2022) LOOK UP AGAIN');
    expect(text).toContain('Cost to win: not published');
    expect(text).toContain('    The average cost per lead is $128.\n      https://example.com/benchmarks');
    expect(text).toContain('  Showed\n    Nothing found');
  });

  it('names the industries when it is given none of them', async () => {
    await expect(funnelResearch('', search([]), 2026)).rejects.toThrow(/roofing, hvac/);
  });
});
