import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { type AuthOptions, createAuth, migrateAuth, type SendCode } from '@prepwon/auth';
import { authDatabase, type ControlDb, openControlDb } from '@prepwon/db';

import { createHandlers, type Handlers } from './app.ts';

export interface ServerConfig {
  /** The control database: organisations, membership and sign-in. */
  controlUrl: string;
  /** Folder for organisation databases. */
  dataDir: string;
  /** Better Auth's secret, at least 32 characters. */
  authSecret: string;
  /** The server's public URL. */
  publicUrl: string;
}

export function configFromEnv(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const authSecret = env.BETTER_AUTH_SECRET;
  if (!authSecret) throw new Error('BETTER_AUTH_SECRET is not set.');
  return {
    controlUrl: env.PREPWON_CONTROL_DB_URL || 'file:./data/control.db',
    dataDir: env.PREPWON_DATA_DIR || './data/orgs',
    authSecret,
    publicUrl: (env.PUBLIC_URL || `http://localhost:${env.PORT ?? 4111}`).replace(/\/$/, ''),
  };
}

/** Makes the folder a `file:` URL points into; libSQL makes the file but not the folder. */
async function ensureFileFolder(url: string): Promise<void> {
  if (!url.startsWith('file:')) return;
  const path = url.startsWith('file://') ? fileURLToPath(url) : url.slice('file:'.length);
  await mkdir(dirname(path), { recursive: true });
}

export interface Server {
  control: ControlDb;
  handlers: Handlers;
}

/** Opens and migrates the control database and Better Auth's tables, then builds the handlers. */
export async function openServer(config: ServerConfig, sendCode: SendCode): Promise<Server> {
  await ensureFileFolder(config.controlUrl);
  const control = openControlDb({ url: config.controlUrl, dataDir: config.dataDir });
  try {
    await control.migrate();
    const options: AuthOptions = {
      database: authDatabase(control.client),
      secret: config.authSecret,
      baseURL: config.publicUrl,
      sendCode,
    };
    await migrateAuth(options);
    return { control, handlers: createHandlers({ control, auth: createAuth(options) }) };
  } catch (error) {
    control.close();
    throw error;
  }
}
