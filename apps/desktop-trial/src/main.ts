/**
 * The trial's commands. See README.md.
 * Everything is kept in one folder on this computer: PREPWON_TRIAL_DIR, or prepwon-desktop-trial in the home folder.
 */
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import type { Booking } from './match.ts'
import { report } from './report.ts'
import type { LogLine } from './sightings.ts'
import { SETUP, watch } from './watch.ts'

const folder = process.env.PREPWON_TRIAL_DIR ?? join(homedir(), 'prepwon-desktop-trial')
const logFile = join(folder, 'log.jsonl')
const { positionals, values } = parseArgs({ allowPositionals: true, options: { minutes: { type: 'string', default: '60' }, setup: { type: 'string', default: '' }, rep: { type: 'string', default: '' } } })
const [command, bookingId] = positionals

const log = (line: LogLine) => {
  mkdirSync(folder, { recursive: true })
  appendFileSync(logFile, `${JSON.stringify(line)}\n`)
  console.log(JSON.stringify(line))
}
const bookings = (): Booking[] => JSON.parse(readFileSync(join(folder, 'bookings.json'), 'utf8'))

if (command === 'watch') {
  const minutes = Number(values.minutes)
  if (!(minutes > 0)) throw new Error('--minutes needs a number above 0')
  const setup = values.setup.split(',').filter(Boolean)
  const known = (app: string): app is keyof typeof SETUP => Object.hasOwn(SETUP, app)
  if (!setup.every(known)) throw new Error(`--setup takes ${Object.keys(SETUP).join(', ')}`)
  const { default: sdk } = await import('@recallai/desktop-sdk')
  const stop = await watch(sdk, { log, setup, uploadToken: process.env.PREPWON_TRIAL_UPLOAD_TOKEN })
  let stopping = false
  const end = () => {
    if (stopping) return
    stopping = true
    void stop().finally(() => process.exit())
  }
  setTimeout(end, minutes * 60_000)
  process.on('SIGINT', end)
  console.log(`Watching for meetings for ${minutes} minutes. Log: ${logFile}`)
} else if (command === 'join') {
  const url = bookings().find((b) => b.id === bookingId)?.url
  if (!bookingId || !url || !/^https:/i.test(url)) throw new Error('join needs the id of a booking with a link')
  log({ at: Date.now(), type: 'join', bookingId })
  spawn('rundll32', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore' }).unref()
} else if (command === 'report') {
  const lines = existsSync(logFile) ? readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map((line): LogLine => JSON.parse(line)) : []
  console.table(report(lines, bookings(), values.rep))
} else {
  throw new Error('Use watch, join or report')
}
