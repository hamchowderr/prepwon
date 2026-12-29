import { basisText, fmt, type LastCall, NUMBER_NAMES, numberQuestions, pageLine, worthText, usualText, WORKSHEET_NAMES } from '@prepwon/domain';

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
  if (report.tried) parts.push(`<p><strong>Ask once they name a problem:</strong> ${esc(report.tried.ask)}</p>`);
  if (report.whoElse) parts.push(`<p><strong>Ask before the next step:</strong> ${esc(report.whoElse.ask)}</p>`);
  if (report.variant) parts.push(`<p><strong>Kind of business:</strong> ${esc(report.variant)}</p>`);
  if (report.focus) {
    const why = report.focus.from === 'problems' ? 'where the likely problems are' : 'usually the weakest part, on published numbers';
    parts.push(`<p><strong>Where to look first:</strong> ${esc(report.focus.name)} (${why})</p>`);
  }
  if (report.problems.length) {
    parts.push('<p><strong>Likely problems to confirm</strong></p>');
    parts.push(list(report.problems.map((p) => `${esc(p.problem)} Ask: ${esc(p.ask)}`)));
  }
  const { worksheet } = report;
  const worth = [
    ['One enquiry', worksheet?.enquiryValue] as const,
    [worksheet?.customerValue?.firstYear ? 'One customer in the first year' : 'One customer', worksheet?.customerValue] as const,
  ].flatMap(([name, v]) => (v ? [`${name}: ${esc(worthText(v))} (${esc(basisText(v))})`] : []));
  if (worth.length) parts.push('<p><strong>What they are usually worth, an estimate to confirm</strong></p>', list(worth));
  const numbers = worksheet
    ? worksheet.rows.map((n) => `<strong>${esc(WORKSHEET_NAMES[n.key])}:</strong> ${esc(n.question)}${n.usual ? ` Usual: ${esc(usualText(n)!)} (${esc(basisText(n.usual))})` : ''}`)
    : numberQuestions(report).map(esc);
  if (numbers.length) parts.push('<p><strong>Numbers to confirm</strong></p>', list(numbers));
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
