/** Turns the trial's log into the meetings it saw. */

type LoggedWindow = { id: string; title?: string; url?: string; platform?: string; process_name?: string }

/** One line of the log. `at` is in milliseconds. */
export type LogLine =
  | { at: number; type: 'detected' | 'updated' | 'closed'; window: LoggedWindow }
  | { at: number; type: 'name'; window: LoggedWindow; name: string }
  | { at: number; type: 'join'; bookingId: string }
  | { at: number; type: 'note'; text: string }

export type Sighting = {
  windowId: string
  /** The meeting app, as Recall names it. */
  platform: string | null
  /** The program the meeting runs in. */
  program: string | null
  title: string | null
  url: string | null
  detectedAt: number
  /** How long after the meeting was noticed its title and link appeared, in milliseconds. */
  titleAfter: number | null
  urlAfter: number | null
  closedAt: number | null
  /** Who was in it, known only while recording. */
  names: string[]
}

export function sightings(lines: LogLine[]): Sighting[] {
  const all: Sighting[] = []
  const open = new Map<string, Sighting>()
  for (const line of lines) {
    if (line.type === 'join' || line.type === 'note') continue
    const { window } = line
    let seen = open.get(window.id)
    if (!seen) {
      if (line.type === 'closed') continue
      seen = { windowId: window.id, platform: null, program: null, title: null, url: null, detectedAt: line.at, titleAfter: null, urlAfter: null, closedAt: null, names: [] }
      open.set(window.id, seen)
      all.push(seen)
    }
    seen.platform = window.platform || seen.platform
    seen.program = window.process_name || seen.program
    if (window.title) {
      seen.titleAfter ??= line.at - seen.detectedAt
      seen.title = window.title
    }
    if (window.url) {
      seen.urlAfter ??= line.at - seen.detectedAt
      seen.url = window.url
    }
    if (line.type === 'name' && !seen.names.includes(line.name)) seen.names.push(line.name)
    if (line.type === 'closed') {
      seen.closedAt = line.at
      open.delete(window.id)
    }
  }
  return all
}
