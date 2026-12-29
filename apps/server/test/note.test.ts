/** The report as a CRM note: every found item shows under its label, with its source. */
import { matchIndustry } from '@prepwon/domain';
import { describe, expect, it } from 'vitest';

import { buildReport, type Playbook } from '../src/report/build.ts';
import { reportNote } from '../src/report/note.ts';
import { REPORT_CHECKLIST } from '../src/report/plan.ts';

const fact = (field: string, value: string | string[], source: string) => ({
  field,
  value,
  confidence: 0.8,
  source,
  corroboration: { evidence: [{ value, source_url: source, exact_text: 'quoted words here', confidence: 0.8 }], sources_agree: true },
});

describe('reportNote', () => {
  it('shows the new site items under their labels, with a link to each source', () => {
    const home = 'https://www.example-roofing.com/';
    const report = buildReport({
      prospect: { name: 'Pat Lee', email: 'pat@example-roofing.com', website: home },
      research: {
        company: { companyName: 'Example Roofing', domain: 'example-roofing.com', website: home, description: 'Roofs.', confidence: 0.8 },
        enrichments: {
          clear_next_step: fact('clear_next_step', '"Get A Free Estimate" button at the top of the home page', home),
          lead_tracking: fact('lead_tracking', ['Google Analytics', 'Meta Pixel'], `${home}#tools`),
          reply_speed: fact('reply_speed', 'Call back within 2 business days', `${home}contact`),
        },
        unknown: [],
      },
      problems: [],
      playbook: null,
      notes: [],
    });
    const { html } = reportNote(report, '2026-12-18T17:00:00Z');
    expect(html).toContain('<li><strong>Clear Next Step:</strong> &quot;Get A Free Estimate&quot; button at the top of the home page (<a href="https://www.example-roofing.com/">source</a>)</li>');
    expect(html).toContain('<li><strong>Lead Tracking:</strong> Google Analytics; Meta Pixel (<a href="https://www.example-roofing.com/#tools">source</a>)</li>');
    expect(html).toContain('<strong>Reply Speed:</strong> Call back within 2 business days');
    // The items not found are listed by label for the call.
    for (const label of ['Prices And Payment', 'Services Not Promoted', 'Reviews On The Website', 'Profile Upkeep']) expect(html).toContain(label);
    expect(REPORT_CHECKLIST.filter((f) => /^[A-Z]/.test(f.displayName) && f.displayName.split(' ').every((w) => /^[A-Z0-9]/.test(w))).length).toBe(REPORT_CHECKLIST.length);
  });

  it('names the kind of business, or asks for the mix first', () => {
    const note = (playbook: Partial<Playbook>) =>
      reportNote(
        buildReport({
          prospect: { name: 'Pat Lee', email: 'pat@example.com', website: 'https://example.com' },
          research: null,
          problems: [],
          playbook: { name: 'Cleaning', values: { leads: null, conv: 0.4, tx: 12, sale: 1500, margin: null }, ...playbook },
          notes: [],
        }),
        '2026-12-18T17:00:00Z',
      ).html;
    expect(note({ variant: 'Commercial Cleaning' })).toContain('<strong>Kind of business:</strong> Commercial Cleaning');
    expect(note({ variant: 'Commercial Cleaning' })).not.toContain('Ask first');
    expect(note({ askFirst: 'How does your work split?' })).toContain('<p><strong>Ask first:</strong> How does your work split?</p>');
  });

  it('lists the questions to open with, the mix among them once', () => {
    const report = buildReport({
      prospect: { name: 'Pat Lee', email: 'pat@example.com', website: 'https://example.com' },
      research: null,
      problems: [],
      playbook: null,
      industry: matchIndustry('cleaning service'),
      notes: [],
    });
    const { html } = reportNote({ ...report, askFirst: report.questions![0]!.ask }, '2026-12-18T17:00:00Z');
    expect(html).toContain('<p><strong>Questions to open with</strong></p><ul><li>How does your work split between home cleaning and commercial cleaning?</li><li>If ten good customers called today');
    expect(html.split('How does your work split')).toHaveLength(2);
    expect(html).toContain('<strong>Ask once they name a problem:</strong> What have you tried for this');
    expect(html).toContain('<strong>Ask before the next step:</strong> Besides you, who else has a say');
  });
});
