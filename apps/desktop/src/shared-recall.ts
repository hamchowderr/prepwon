import { release } from 'node:os';

import { app } from 'electron';

import { type Hears, type Recall, type Sdk, soundPermissions, startRecall } from './recall.ts';

const listeners: Hears[] = [];
let recall: Promise<Recall | null> | null = null;

async function start(): Promise<Recall | null> {
  try {
    // Only a copy run from source can use a stand-in.
    const from = (!app.isPackaged && process.env.PREPWON_RECALL_SDK) || '@recallai/desktop-sdk';
    const { default: sdk } = (await import(from)) as { default: Sdk };
    const hears: Hears = {
      changed: () => listeners.forEach((l) => l.changed?.()),
      opened: (meeting) => listeners.forEach((l) => l.opened?.(meeting)),
      closed: (id) => listeners.forEach((l) => l.closed?.(id)),
      ended: (id, why) => listeners.forEach((l) => l.ended?.(id, why)),
      online: (is) => listeners.forEach((l) => l.online?.(is)),
      joined: (id, who) => listeners.forEach((l) => l.joined?.(id, who)),
      noteFailed: (id) => listeners.forEach((l) => l.noteFailed?.(id)),
    };
    return await startRecall(sdk, hears, soundPermissions(process.platform, release()));
  } catch (error) {
    console.error('Recall could not start', error);
    return null;
  }
}

/** The app's one copy of Recall, started the first time it is asked for. Null where it can't run. */
export function sharedRecall(hears: Hears): Promise<Recall | null> {
  listeners.push(hears);
  return (recall ??= start());
}
