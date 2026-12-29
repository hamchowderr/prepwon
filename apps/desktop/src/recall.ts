import type RecallAiSdk from '@recallai/desktop-sdk';
import type { Permission, PermissionStatusEvent } from '@recallai/desktop-sdk';

/** The parts of Recall's Desktop Recording SDK this app uses. */
export type Sdk = Pick<typeof RecallAiSdk, 'init' | 'addEventListener' | 'requestPermission'>;
type AppPermission = Extract<Permission, 'browser-automation' | 'zoom-raw-media' | 'teams-automation'>;
type Status = PermissionStatusEvent['status'];

export interface Recall {
  /** The last thing Recall said about a permission, if anything. */
  status(permission: AppPermission): Status | undefined;
  inMeeting(): boolean;
  /** Sets one meeting app up. Recall may close and reopen that app. */
  request(permission: AppPermission): Promise<Status | 'timeout'>;
}

/** Recall's servers our key belongs to. */
const API = 'https://us-west-2.recall.ai';

/** Starts Recall's SDK, which then reports meetings opening and closing. Rejects where it can't run. */
export async function startRecall(sdk: Sdk, changed: () => void, waitMs = 90_000): Promise<Recall> {
  const statuses = new Map<Permission, Status>();
  const meetings = new Set<string>();
  const waiting = new Map<Permission, (status: Status) => void>();
  sdk.addEventListener('permission-status', ({ permission, status }) => {
    statuses.set(permission, status);
    // Recall repeats "not asked yet" while it works.
    if (status !== 'not_requested') waiting.get(permission)?.(status);
    changed();
  });
  sdk.addEventListener('meeting-detected', ({ window }) => {
    meetings.add(window.id);
    changed();
  });
  sdk.addEventListener('meeting-closed', ({ window }) => {
    meetings.delete(window.id);
    changed();
  });
  // It starts again by itself and reports the meetings still open.
  sdk.addEventListener('shutdown', () => meetings.clear());
  await sdk.init({ apiUrl: API, acquirePermissionsOnStartup: [], restartOnError: true, telemetryMode: 'off' });

  return {
    status: (permission) => statuses.get(permission),
    inMeeting: () => meetings.size > 0,
    async request(permission) {
      let timer: NodeJS.Timeout | undefined;
      const answer = new Promise<Status | 'timeout'>((resolve) => {
        waiting.set(permission, resolve);
        timer = setTimeout(() => resolve('timeout'), waitMs);
      });
      try {
        await sdk.requestPermission(permission);
        return await answer;
      } catch {
        return 'error';
      } finally {
        clearTimeout(timer);
        waiting.delete(permission);
      }
    },
  };
}
