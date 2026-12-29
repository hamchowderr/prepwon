import type { Sdk } from '../src/recall.ts';

type Listener = (event: unknown) => void;

/** Recall's SDK without its Windows program: it answers with what a test tells it to. */
export function fakeSdk() {
  const listeners = new Map<string, Listener[]>();
  const requests: string[] = [];
  const emit = (type: string, event: unknown) => {
    for (const listener of listeners.get(type) ?? []) listener(event);
  };
  const status = (permission: string, value: string) => emit('permission-status', { permission, status: value, granted: value === 'granted' });
  const ended = (id: string) => emit('recording-ended', { window: { id } });
  const answers: Record<string, string> = {};
  /** Meetings asked to be recorded, with their token, and ones asked to stop. */
  const started: string[] = [];
  const stopped: string[] = [];
  /** What happens to a recording asked for: it begins, never answers, or is refused. */
  const recording = { answer: 'begins' as 'begins' | 'silent' | 'throws' };
  let prepared = 0;
  const sdk = {
    init: async () => null,
    addEventListener: (type: string, listener: Listener) => void listeners.set(type, [...(listeners.get(type) ?? []), listener]),
    requestPermission: async (permission: string) => {
      requests.push(permission);
      status(permission, 'not_requested');
      const answer = answers[permission] ?? 'granted';
      if (answer === 'throws') throw new Error('The SDK is not running');
      if (answer !== 'silent') setTimeout(() => status(permission, answer), 5);
      return null;
    },
    prepareDesktopAudioRecording: async () => `sound-${++prepared}`,
    startRecording: async ({ windowId, uploadToken }: { windowId: string; uploadToken: string }) => {
      started.push(`${windowId} ${uploadToken}`);
      if (recording.answer === 'throws') throw new Error('No such meeting');
      if (recording.answer === 'begins') setTimeout(() => emit('recording-started', { window: { id: windowId }, rawMedia: true }), 5);
      return null;
    },
    stopRecording: async ({ windowId }: { windowId: string }) => {
      stopped.push(windowId);
      setTimeout(() => ended(windowId), 5);
      return null;
    },
  } as unknown as Sdk;
  return {
    sdk,
    requests,
    answers,
    status,
    started,
    stopped,
    recording,
    ended,
    join: (id: string, who: number, name: string | null) => emit('realtime-event', { window: { id }, event: 'participant_events.join', data: { data: { participant: { id: who, name } } } }),
    note: (id: string, sent: 'sent' | 'timeout' | 'cancelled') => emit('compliance-message-status', { window: { id }, status: sent }),
    meeting: (id: string, open: boolean, platform?: string) => emit(open ? 'meeting-detected' : 'meeting-closed', { window: { id, platform } }),
    updated: (id: string, platform: string) => emit('meeting-updated', { window: { id, platform } }),
    network: (status: 'disconnected' | 'reconnected') => emit('network-status', { status }),
    exit: () => emit('shutdown', { code: 1, signal: '' }),
  };
}
