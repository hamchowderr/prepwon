import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LibSQLStore } from '@mastra/libsql';

import { type AuthOptions, createAuth, migrateAuth, type SendCode } from '@prepwon/auth';
import { adminEmailsFromEnv, authDatabase, betaStore, type ControlDb, type ControlOptions, openControlDb, orgDbOptionsFromEnv } from '@prepwon/db';

import { RecallClient, type RecallRegion } from '@prepwon/meetings';

import { createHandlers, type Handlers, type ServerDeps } from './app.ts';
import type { AfterCallEvents } from './aftercall/events.ts';
import type { NoticeChannels } from './notices/channels.ts';
import type { Notify } from './notices/store.ts';
import type { UsageMeter } from './usage/caps.ts';
import type { CalendarService } from './calendar/service.ts';
import type { LiveCalls } from './live/service.ts';

export interface ServerConfig {
  /** The control database: organisations, membership and sign-in. */
  controlUrl: string;
  /** Token for a Turso control database. */
  controlToken?: string;
  /** Folder for organisation databases when they are files. */
  dataDir: string;
  /** Where organisation databases are made: files under `dataDir` unless this says Turso. */
  orgDb?: Pick<ControlOptions, 'dataDir' | 'provisionOrgDb' | 'orgAuthToken'>;
  /** Better Auth's secret, at least 32 characters. */
  authSecret: string;
  /** The server's public URL. */
  publicUrl: string;
  /** Mastra's own storage: workflow runs, so a restart picks them up again. */
  mastraUrl: string;
  /**
   * `waitlist`: a new email makes an account only once approved on the beta
   * waitlist, invited to a company, or an admin's. Left out, anyone may (tests).
   */
  signUps?: 'waitlist' | 'open';
  /** Admin emails, lower-cased (PREPWON_ADMIN_EMAILS). */
  adminEmails?: ReadonlySet<string>;
}

export function configFromEnv(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const authSecret = env.BETTER_AUTH_SECRET;
  if (!authSecret) throw new Error('BETTER_AUTH_SECRET is not set.');
  return {
    controlUrl: env.PREPWON_CONTROL_DB_URL || 'file:./data/control.db',
    controlToken: env.PREPWON_CONTROL_DB_TOKEN || undefined,
    dataDir: env.PREPWON_DATA_DIR || './data/orgs',
    orgDb: orgDbOptionsFromEnv(env),
    authSecret,
    publicUrl: (env.PUBLIC_URL || `http://localhost:${env.PORT ?? 4111}`).replace(/\/$/, ''),
    mastraUrl: env.PREPWON_MASTRA_DB_URL || 'file:./data/mastra.db',
    signUps: env.PREPWON_SIGN_UPS === 'open' ? 'open' : 'waitlist',
    adminEmails: adminEmailsFromEnv(env),
  };
}

/** Makes the folder a `file:` URL points into; libSQL makes the file but not the folder. */
async function ensureFileFolder(url: string): Promise<void> {
  if (!url.startsWith('file:')) return;
  const path = url.startsWith('file://') ? fileURLToPath(url) : url.slice('file:'.length);
  await mkdir(dirname(path), { recursive: true });
}

/**
 * Mastra's own store (memory, workflow runs, chat state). Its folder is made first: libSQL cannot
 * open a file in a folder that does not exist yet, and this runs before openServer.
 */
export async function openMastraStore(url: string, authToken?: string) {
  await ensureFileFolder(url);
  const storage = new LibSQLStore({ id: 'prepwon-mastra', url, authToken });
  return { storage, memoryStore: await storage.getStore('memory') };
}

export interface Server {
  control: ControlDb;
  handlers: Handlers;
}

/** The operator's Recall client from `RECALL_API_KEY` (and `RECALL_REGION`), or null when no key is set. */
export function recallFromEnv(env: NodeJS.ProcessEnv = process.env): RecallClient | null {
  const apiKey = env.RECALL_API_KEY?.trim();
  if (!apiKey) return null;
  return new RecallClient({ apiKey, region: (env.RECALL_REGION as RecallRegion | undefined) || undefined });
}

/** Opens and migrates the control database and Better Auth's tables, then builds the handlers. */
/** What the server adds to sign-in and bookings; the calendar service is built on the opened control database. */
export type ServerExtras = Omit<ServerDeps, 'control' | 'auth' | 'calendars' | 'live' | 'afterCall' | 'noticeChannels' | 'notify' | 'usage' | 'screenSecret' | 'publicUrl'> & {
  calendars?: (control: ControlDb) => CalendarService;
  live?: (control: ControlDb) => LiveCalls;
  afterCall?: (control: ControlDb) => AfterCallEvents;
  noticeChannels?: (control: ControlDb) => NoticeChannels;
  notify?: (control: ControlDb) => Notify;
  usage?: (control: ControlDb) => UsageMeter;
};

export async function openServer(
  config: Pick<ServerConfig, 'controlUrl' | 'dataDir' | 'authSecret' | 'publicUrl'> & Partial<ServerConfig>,
  sendCode: SendCode,
  extra: ServerExtras = {},
): Promise<Server> {
  await ensureFileFolder(config.controlUrl);
  if (config.mastraUrl) await ensureFileFolder(config.mastraUrl);
  const control = openControlDb({ url: config.controlUrl, authToken: config.controlToken, ...(config.orgDb ?? { dataDir: config.dataDir }) });
  try {
    await control.migrate();
    const options: AuthOptions = {
      database: authDatabase(control.client),
      secret: config.authSecret,
      baseURL: config.publicUrl,
      sendCode,
      canSignIn:
        config.signUps === 'waitlist'
          ? (email) => betaStore(control.client).canSignIn(email, config.adminEmails ?? new Set())
          : undefined,
    };
    await migrateAuth(options);
    const { calendars, live, afterCall, noticeChannels, notify, usage, ...rest } = extra;
    // Made first: the other services read it.
    const meter = usage?.(control);
    return {
      control,
      handlers: createHandlers({
        control,
        auth: createAuth(options),
        ...rest,
        calendars: calendars?.(control),
        live: live?.(control),
        afterCall: afterCall?.(control),
        noticeChannels: noticeChannels?.(control),
        notify: notify?.(control),
        usage: meter,
        screenSecret: config.authSecret,
        publicUrl: config.publicUrl,
      }),
    };
  } catch (error) {
    control.close();
    throw error;
  }
}
