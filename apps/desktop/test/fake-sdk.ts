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
  const answers: Record<string, string> = {};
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
  } as unknown as Sdk;
  return {
    sdk,
    requests,
    answers,
    status,
    meeting: (id: string, open: boolean) => emit(open ? 'meeting-detected' : 'meeting-closed', { window: { id } }),
    exit: () => emit('shutdown', { code: 1, signal: '' }),
  };
}
