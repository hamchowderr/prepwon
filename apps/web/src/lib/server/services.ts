import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { type Auth, type AuthOptions, createAuth, migrateAuth } from "@prepwon/auth";
import { authDatabase, type ControlDb, openControlDb, orgDbOptionsFromEnv } from "@prepwon/db";
import { readConfig, type ServerConfig } from "./config";
import { mailerFromEnv, mailSenderFromEnv, type SendCode, type SendMail } from "./mailer";

export interface Services {
  config: ServerConfig;
  control: ControlDb;
  auth: Auth;
  /** Sends emails other than sign-in codes, such as team invites. */
  sendMail: SendMail;
}

type Env = Record<string, string | undefined>;

/** Makes the folder of a `file:` database URL; libSQL creates the file but not its folder. */
async function ensureFileDir(url: string): Promise<void> {
  if (!url.startsWith("file:")) return;
  await mkdir(dirname(resolve(url.slice("file:".length))), { recursive: true });
}

/**
 * Opens the control database, applies its migrations and Better Auth's, and
 * builds the auth instance. Both migrations are safe to run again.
 */
export async function startServices(env: Env = process.env, sendCode?: SendCode, sendMail?: SendMail): Promise<Services> {
  const config = readConfig(env);
  const send = sendCode ?? mailerFromEnv(env, config.baseURL);
  const mail = sendMail ?? mailSenderFromEnv(env, config.baseURL);
  await ensureFileDir(config.controlDbUrl);
  const control = openControlDb({ url: config.controlDbUrl, authToken: config.controlDbToken, ...orgDbOptionsFromEnv(env) });
  try {
    await control.migrate();
    const options: AuthOptions = {
      database: authDatabase(control.client),
      secret: config.authSecret,
      baseURL: config.baseURL,
      sendCode: send,
    };
    await migrateAuth(options);
    return { config, control, auth: createAuth(options), sendMail: mail };
  } catch (error) {
    control.close();
    throw error;
  }
}

const KEY = Symbol.for("prepwon.services");
type Holder = { [KEY]?: Promise<Services> };

/**
 * The server's one set of services, started on first use and kept on
 * globalThis so development reloads reuse it. A failed start is not cached:
 * the next request tries again once the setting is fixed.
 */
export function services(): Promise<Services> {
  const holder = globalThis as Holder;
  if (!holder[KEY]) {
    holder[KEY] = startServices().catch((error: unknown) => {
      delete holder[KEY];
      throw error;
    });
  }
  return holder[KEY];
}
