/**
 * Transcripts of calls recorded somewhere else, as people paste them: "Name:
 * words" lines, a name and a time above the words (Otter, Fathom, Zoom), and
 * caption files (VTT, SRT). Browser-safe: no Node imports.
 */
import type { Line } from './call.ts'

/** A turn of the call before anyone says whose side the speaker is on. */
export type Turn = Pick<Line, 'speaker' | 'text' | 'at'>

/** About four hours of talk. */
export const MAX_PASTED_CHARS = 300_000

const TIME = String.raw`(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?`
/** A name starts with a capital letter and so does each of its words, or with a digit ("Speaker 1"), so a sentence with a colon in it is not read as one. */
const NAME = String.raw`[\p{Lu}\p{Lo}][^\s:\]]*(?: [\p{Lu}\p{Lo}\d(&][^\s:\]]*){0,5}`
const CUE = new RegExp(String.raw`^(${TIME})\s*-->\s*${TIME}`)
const AFTER_TIME = new RegExp(String.raw`^[[(]?(${TIME})[\])]?\s*(?:[-–—]\s*)?(.*)$`)
const NAME_THEN_TIME = new RegExp(String.raw`^\[?(${NAME})(?=[\]\s])\]?\s*(?:[-–—|•·,]\s*)?[[(]?(${TIME})[\])]?\s*(?:[AaPp][Mm])?\s*(?:[:-]\s*(.*))?$`, 'u')
const NAMED = new RegExp(String.raw`^\[?(${NAME})\]?\s*:(?!\d)\s*(.*)$`, 'u')
const ONLY_NAME = new RegExp(String.raw`^(${NAME})$`, 'u')
const VOICE = /^<v(?:\.[^ >]*)? ([^>]+)>(.*?)(?:<\/v>)?$/

function seconds(time: string): number {
  return time
    .replace(/[.,]\d+$/, '')
    .split(':')
    .reduce((sum, part) => sum * 60 + Number(part), 0)
}

/** The transcript's turns, in order. Words before the first name are left out. Empty when no line names its speaker. */
export function parseTranscript(text: string): Turn[] {
  const turns: Turn[] = []
  let at = 0
  let open = false
  const start = (speaker: string, words = '') => {
    const last = turns.at(-1)
    // Captions name the speaker on every cue: one turn stays one turn.
    if (last?.speaker === speaker.trim() && last.text) last.text = `${last.text} ${words}`.trim()
    else turns.push({ speaker: speaker.trim(), text: words.trim(), at })
    open = true
  }
  const lines = text.split(/\r?\n/).map((l) => l.trim())
  for (const [i, line] of lines.entries()) {
    if (!line || /^WEBVTT\b/.test(line) || (/^\d+$/.test(line) && CUE.test(lines[i + 1] ?? ''))) continue
    const cue = CUE.exec(line)
    if (cue) {
      at = seconds(cue[1]!)
      continue
    }
    const voice = VOICE.exec(line)
    if (voice) {
      start(voice[1]!, voice[2])
      continue
    }
    const headed = NAME_THEN_TIME.exec(line)
    if (headed) {
      at = seconds(headed[2]!)
      start(headed[1]!, headed[3])
      continue
    }
    const timed = AFTER_TIME.exec(line)
    const rest = timed ? timed[2]! : line
    if (timed) at = seconds(timed[1]!)
    const named = NAMED.exec(rest)
    if (named) {
      start(named[1]!, named[2])
      continue
    }
    // "0:12 Dana Owner" over her words.
    const alone = timed && ONLY_NAME.exec(rest)
    if (alone && lines[i + 1] && !AFTER_TIME.test(lines[i + 1]!)) {
      start(alone[1]!)
      continue
    }
    if (open && rest) turns.at(-1)!.text = `${turns.at(-1)!.text} ${rest}`.trim()
  }
  return turns.filter((t) => t.text)
}

/** Everyone who speaks, in the order they first do, with the first thing they say. */
export function speakersIn(turns: Turn[]): { name: string; first: string }[] {
  const seen = new Map<string, string>()
  for (const t of turns) if (!seen.has(t.speaker)) seen.set(t.speaker, t.text)
  return [...seen].map(([name, first]) => ({ name, first }))
}

const clock = (at: number) => {
  const s = Math.max(0, Math.floor(at))
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':')
}

/** Turns as text `parseTranscript` reads back. */
export const transcriptText = (turns: Turn[]): string => turns.map((t) => `[${clock(t.at)}] ${t.speaker}: ${t.text.replace(/\s+/g, ' ')}`).join('\n')
