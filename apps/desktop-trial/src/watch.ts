/** Listens to Recall's Desktop Recording SDK and logs every meeting it notices. */
import type { RealtimeEvent, RecallAiSdkWindow } from '@recallai/desktop-sdk'
import type { LogLine } from './sightings.ts'

type Sdk = Pick<typeof import('@recallai/desktop-sdk'), 'init' | 'shutdown' | 'addEventListener' | 'requestPermission' | 'startRecording' | 'stopRecording'>

/** Meeting apps to set up for recording. Setup can restart the app or browser, so it is asked for by name. */
export const SETUP = { meet: 'browser-automation', teams: 'teams-automation', zoom: 'zoom-raw-media' } as const

export type WatchOptions = {
  log: (line: LogLine) => void
  setup?: (keyof typeof SETUP)[]
  /** Records the next meeting, once. Without it nothing is recorded. */
  uploadToken?: string
  now?: () => number
}

/** Starts watching; the returned function stops the recording, if any, and then the SDK. */
export async function watch(sdk: Sdk, { log, setup = [], uploadToken, now = Date.now }: WatchOptions): Promise<() => Promise<void>> {
  let token = uploadToken
  let recording: string | null = null
  let ended = () => {}
  const note = (text: string) => log({ at: now(), type: 'note', text })
  const facts = ({ id, title, url, platform, process_name }: RecallAiSdkWindow) => ({ id, title, url, platform, process_name })

  sdk.addEventListener('meeting-detected', ({ window }) => {
    log({ at: now(), type: 'detected', window: facts(window) })
    if (!token) return
    const uploadToken = token
    // A token is for one recording.
    token = undefined
    recording = window.id
    sdk.startRecording({ windowId: window.id, uploadToken }).catch((error: unknown) => {
      recording = null
      note(`recording did not start: ${String(error)}`)
    })
  })
  sdk.addEventListener('meeting-updated', ({ window }) => log({ at: now(), type: 'updated', window: facts(window) }))
  sdk.addEventListener('meeting-closed', ({ window }) => log({ at: now(), type: 'closed', window: facts(window) }))
  sdk.addEventListener('realtime-event', ({ window, event, data }: RealtimeEvent) => {
    const name: unknown = data?.data?.participant?.name ?? data?.participant?.name
    if (event.startsWith('participant_events.') && typeof name === 'string' && name) log({ at: now(), type: 'name', window: facts(window), name })
  })
  sdk.addEventListener('recording-started', () => note('recording started'))
  sdk.addEventListener('recording-ended', () => {
    recording = null
    note('recording ended')
    ended()
  })
  sdk.addEventListener('permission-status', ({ permission, status }) => note(`${permission}: ${status}`))
  sdk.addEventListener('error', ({ type, message }) => note(`error ${type}: ${message}`))

  // Recall's diagnostic logs would carry meeting links and names off this computer.
  await sdk.init({ apiUrl: 'https://us-west-2.recall.ai', acquirePermissionsOnStartup: [], telemetryMode: 'off' })
  for (const app of setup) await sdk.requestPermission(SETUP[app])

  return async () => {
    if (recording) {
      const done = new Promise<void>((resolve) => {
        ended = resolve
        setTimeout(resolve, 10_000).unref()
      })
      await sdk.stopRecording({ windowId: recording })
      await done
    }
    await sdk.shutdown()
  }
}
