import { describe, expect, it, vi } from 'vitest'
import { report } from '../src/report.ts'
import type { LogLine } from '../src/sightings.ts'
import { watch, type WatchOptions } from '../src/watch.ts'

/** Recall's SDK with nothing behind it: `emit` plays its events. */
function fakeSdk() {
  const listeners = new Map<string, (event: never) => void>()
  const calls: string[] = []
  const emit = (type: string, event: unknown) => listeners.get(type)?.(event as never)
  const sdk = {
    addEventListener: (type: string, listener: (event: never) => void) => void listeners.set(type, listener),
    init: vi.fn(async () => (calls.push('init'), null)),
    requestPermission: vi.fn(async () => null),
    startRecording: vi.fn(async () => null),
    stopRecording: vi.fn(async ({ windowId }: { windowId: string }) => {
      calls.push('stop')
      emit('recording-ended', { window: { id: windowId } })
      return null
    }),
    shutdown: vi.fn(async () => (calls.push('shutdown'), null)),
  }
  return { sdk, emit, calls }
}
async function start(options: Partial<WatchOptions> = {}) {
  const fake = fakeSdk()
  const lines: LogLine[] = []
  let clock = 0
  const stop = await watch(fake.sdk, { log: (line) => lines.push(line), now: () => clock, ...options })
  return { ...fake, lines, stop, tick: (ms: number) => (clock += ms) }
}
const window = { id: 'w1', platform: 'google-meet' }
const url = 'https://meet.google.com/abc-defg-hij'

describe('watch', () => {
  it('times how long the link took, and records nothing', async () => {
    const { sdk, emit, lines, tick, stop } = await start()
    emit('meeting-detected', { window })
    tick(3200)
    emit('meeting-updated', { window: { ...window, url, title: 'Intro call' } })
    tick(1000)
    emit('meeting-updated', { window: { ...window, url, title: 'Intro call' } })
    emit('meeting-closed', { window: { id: 'w1' } })
    await stop()
    expect(sdk.startRecording).not.toHaveBeenCalled()
    expect(sdk.stopRecording).not.toHaveBeenCalled()
    const booking = { id: 'a', name: 'Dana Ortiz', title: 'Intro call', startsAt: new Date(0).toISOString(), endsAt: new Date(1_800_000).toISOString(), url }
    expect(report(lines, [booking], '')).toMatchObject([{ app: 'google-meet', link: '3.2s', title: '3.2s', names: 0, answer: 'match Dana Ortiz (link)' }])
  })

  it('keeps Recall from collecting logs, and asks for app setup only by name', async () => {
    const { sdk } = await start({ setup: ['zoom'] })
    expect(sdk.init).toHaveBeenCalledWith(expect.objectContaining({ telemetryMode: 'off', acquirePermissionsOnStartup: [] }))
    expect(sdk.requestPermission.mock.calls).toEqual([['zoom-raw-media']])
  })

  it('records one meeting per token, logs who joined, and stops before shutting down', async () => {
    const { sdk, emit, lines, calls, stop } = await start({ uploadToken: 'token' })
    emit('meeting-detected', { window })
    emit('meeting-detected', { window: { id: 'w2' } })
    expect(sdk.startRecording.mock.calls).toEqual([[{ windowId: 'w1', uploadToken: 'token' }]])
    emit('realtime-event', { window, event: 'participant_events.join', data: { data: { participant: { name: 'Dana Ortiz' } } } })
    emit('realtime-event', { window, event: 'transcript.data', data: { data: { participant: { name: 'Someone' } } } })
    expect(lines.filter((line) => line.type === 'name')).toMatchObject([{ name: 'Dana Ortiz' }])
    await stop()
    expect(calls).toEqual(['init', 'stop', 'shutdown'])
  })

  it('counts a window used again as a new meeting', async () => {
    const { emit, lines } = await start()
    for (let i = 0; i < 2; i++) {
      emit('meeting-detected', { window })
      emit('meeting-closed', { window })
    }
    expect(report(lines, [], '').map((row) => row.answer)).toEqual(['ask the rep', 'ask the rep'])
  })
})
