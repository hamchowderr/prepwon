import { fmt, type LastCall, NUMBER_NAMES, pageLine } from '@prepwon/domain';

import type { Report } from './build.ts';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const list = (items: string[]) => (items.length ? `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>` : '');

/** The report as a CRM note: the last call when there was one, what to confirm on the call, and the questions to ask. */
export function reportNote(report: Report, startAt: string, last: LastCall | null = null): { title: string; html: string } {
  const parts = [`<p>Pre-call report for the call on ${esc(new Date(startAt).toUTCString())}. A starting point to confirm on the call, not a finding.</p>`];
  if (last) {
    parts.push(`<p><strong>The last call, ${esc(new Date(last.at).toUTCString())}</strong></p>`);
    parts.push(
      list([
        ...last.agreed.map((a) => `Agreed: ${esc(a)}`),
        ...last.open.map((o) => `Still open: ${esc(o)}`),
        ...last.numbers.map((n) => `${esc(NUMBER_NAMES[n.key])}: ${esc(fmt(n.key, n.value))}`),
        ...(last.page ? [esc(pageLine(last.page))] : []),
      ]),
    );
  }
  if (report.company.description) parts.push(`<p>${esc(report.company.description)}</p>`);
  if (report.facts.length) {
    parts.push('<p><strong>What the research found</strong></p>');
    parts.push(list(report.facts.map((f) => `<strong>${esc(f.label)}:</strong> ${esc(Array.isArray(f.value) ? f.value.join('; ') : String(f.value))}${f.source ? ` (<a href="${esc(f.source)}">source</a>)` : ''}`)));
  }
  if (report.questions?.length) {
    parts.push('<p><strong>Questions to open with</strong></p>');
    parts.push(list(report.questions.map((q) => esc(q.ask))));
  } else if (report.askFirst) parts.push(`<p><strong>Ask first:</strong> ${esc(report.askFirst)}</p>`);
  if (report.whoElse) parts.push(`<p><strong>Ask before the next step:</strong> ${esc(report.whoElse.ask)}</p>`);
  if (report.focus) parts.push(`<p><strong>Where to start:</strong> ${esc(report.focus.name)} (from the ${esc(report.focus.playbook)} playbook${report.variant ? `, ${esc(report.variant)}` : ''})</p>`);
  if (report.problems.length) {
    parts.push('<p><strong>Likely problems to confirm</strong></p>');
    parts.push(list(report.problems.map((p) => `${esc(p.problem)} Ask: ${esc(p.ask)}`)));
  }
  if (report.numbersToAsk.length) parts.push('<p><strong>Numbers to ask for</strong></p>');
  parts.push(list(report.numbersToAsk.map((n) => esc(n.question))));
  if (report.notFound.length) parts.push(`<p>Not found before the call: ${esc(report.notFound.join(', '))}.</p>`);
  return { title: 'Prepwon Report', html: parts.join('') };
}

/** Prepwon's own CRM fields for the report: short values a rep can filter or show in a list. */
export function reportFields(report: Report, status: 'ready' | 'incomplete'): Record<string, string> {
  return {
    prepwon_report_status: status === 'ready' ? 'Ready' : 'Incomplete',
    prepwon_focus: report.focus?.name ?? '',
    prepwon_likely_problems: report.problems.map((p) => p.problem).join('\n'),
  };
}
