/**
 * Reads what a prospect wrote on the booking form from the calendar invite.
 * Only invites a booking tool wrote are read: in one written by hand, a line
 * such as "Agenda: pricing" is the rep's own. Browser-safe: no Node imports.
 */
import { plainInvite } from './invite.ts'

export interface FormAnswer {
  question: string
  answer: string
}

/** Longer invites are cut: calendars cap a description far below this. */
const MAX_TEXT = 20_000
/** Headings the booking tool or the host fills in, not the prospect. */
const TOOL_HEADING = /^(what|when|who|where|location|event name|event|description|event description|duration|(invitee |attendee |your )?time ?zone|organi[sz]er|host|attendees?|guests?|participants|meeting (link|url|id)|join( .*)?|passcode|cancel(lation)?( (link|here|url))?|reschedule( (link|here|url))?)$/i
/** Where the tool's or the meeting app's own closing text starts. */
const CLOSING = /^(need to (make (a change|changes)|(cancel|reschedule)( or (cancel|reschedule))?)( to this (event|booking|meeting))?\?|powered by (calendly|cal\.com|fluentbooking)|[-_─~:]{10,})/i
/** A line that is only a link, with at most a few words naming it. */
const ONLY_LINK = /^(?:[^\s:]+\s+){0,4}(?:[^\s:]+:\s*)?((?:https?:\/\/|www\.)\S+)$/i
/** Meeting rooms and booking pages, and any page that changes or cancels a booking. */
const BOOKING_LINK = /^(?:https?:\/\/)?(?:[\w-]+\.)*(?:(?:meet|calendar)\.google\.com|zoom\.us|zoomgov\.com|teams\.(?:microsoft|live)\.com|webex\.com|whereby\.com|jit\.si|calendly\.com|cal\.com|savvycal\.com|tidycal\.com)(?:[/?#:]|$)|[/?&=_-](?:cancel|resched)/i

const isBookingLink = (line: string) => {
  const link = ONLY_LINK.exec(line)?.[1]
  return !!link && BOOKING_LINK.test(link)
}

/** FluentBooking and Cal.com: a heading alone on its line after an empty one, its answer on the lines below. */
function stacked(lines: string[]): FormAnswer[] {
  // Some calendars drop the empty lines; then every line that ends with a colon is one.
  const spaced = lines.slice(0, -1).some((l) => !l)
  const found: { question: string; lines: string[] }[] = []
  for (const [i, line] of lines.entries()) {
    if (line.endsWith(':') && (!spaced || i === 0 || !lines[i - 1])) found.push({ question: line.replace(/\s*:$/, ''), lines: [] })
    else found.at(-1)?.lines.push(line)
  }
  return found.map((f) => ({ question: f.question, answer: f.lines.join('\n') }))
}

/** Calendly: "Question: answer" on one line, longer answers running on below. */
function inline(lines: string[]): FormAnswer[] {
  const found: { question: string; lines: string[] }[] = []
  for (const line of lines) {
    const m = /^(.{2,300}?)\s*:(?:\s+(.*))?$/.exec(line)
    if (m) found.push({ question: m[1]!, lines: [m[2] ?? ''] })
    else found.at(-1)?.lines.push(line)
  }
  return found.map((f) => ({ question: f.question, answer: f.lines.join('\n') }))
}

/** The form's questions with what the prospect answered, word for word. None from an invite no known booking tool wrote. */
export function readFormAnswers(description: string): FormAnswer[] {
  const all = plainInvite(description.slice(0, MAX_TEXT)).split(/\r?\n/).map((l) => l.trim())
  const has = (heading: RegExp) => all.some((l) => heading.test(l))
  const read = has(/^who:$/i) && has(/^(what|when):$/i) ? stacked : has(/\bcalendly\.com\b/i) ? inline : null
  if (!read) return []
  const end = all.findIndex((l) => CLOSING.test(l))
  const lines = (end < 0 ? all : all.slice(0, end)).filter((l) => !isBookingLink(l))
  return read(lines)
    .map((a) => ({ question: a.question, answer: a.answer.replace(/\n{3,}/g, '\n\n').trim() }))
    .filter((a) => a.answer && !TOOL_HEADING.test(a.question))
}
