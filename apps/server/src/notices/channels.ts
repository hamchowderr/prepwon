import { createHash, randomBytes } from 'node:crypto';

import { createDiscordAdapter, type DiscordAdapter } from '@chat-adapter/discord';
import { decodeKey, decryptToken, type EncryptedTokenData, encryptToken } from '@chat-adapter/shared';
import { createSlackAdapter, type SlackAdapter, type SlackInstallation } from '@chat-adapter/slack';
import { createTeamsAdapter, type TeamsAdapter } from '@chat-adapter/teams';
import { createTelegramAdapter, type TelegramAdapter } from '@chat-adapter/telegram';
import { type ControlDb, teamStore } from '@prepwon/db';
import { WebClient } from '@slack/web-api';
import { OAuth2Client } from 'arctic';
import { Actions, type Adapter, type Author, Card, CardText, Chat, LinkButton, type StateAdapter } from 'chat';

import type { NewNotice } from './store.ts';

/**
 * Copies of a rep's notices in Slack, Microsoft Teams, Telegram and Discord,
 * through the Chat SDK. One Prepwon app per platform, run with the operator's
 * credentials: a Slack app installed per workspace by OAuth, one multi-tenant
 * Teams bot, one Telegram bot, one Discord bot added to a server by OAuth. A rep links their own account; the app stays the home of every
 * notice, and a failed copy never loses one.
 *
 * Durable data lives in Prepwon's databases, not the Chat SDK state adapter:
 * Slack bot tokens (encrypted) in the control database, read back through the
 * adapter's `installationProvider`; each rep's destination in their org database.
 */
export type NoticePlatform = 'slack' | 'teams' | 'telegram' | 'discord';
export const NOTICE_PLATFORMS: readonly NoticePlatform[] = ['slack', 'teams', 'telegram', 'discord'];
export const PLATFORM_NAMES: Record<NoticePlatform, string> = { slack: 'Slack', teams: 'Microsoft Teams', telegram: 'Telegram', discord: 'Discord' };

export interface NoticeChannelsConfig {
  slack?: { clientId: string; clientSecret: string; signingSecret: string; encryptionKey: string; apiUrl?: string };
  teams?: { appId: string; appPassword?: string; tenantId?: string; installUrl: string; apiUrl?: string; token?: (scope: string | string[]) => Promise<string>;
    /** Replaces Microsoft's JWT check of inbound activities. Tests only. */
    webhookVerifier?: (request: Request, body: string) => unknown;
  };
  telegram?: { botToken: string; secretToken: string; userName: string; apiUrl?: string };
  discord?: { clientId: string; clientSecret: string; botToken: string; apiUrl?: string };
}

/** Each platform whose credentials are all set. */
export function noticeChannelsConfigFromEnv(env: NodeJS.ProcessEnv): NoticeChannelsConfig {
  const v = (k: string) => env[k]?.trim() || undefined;
  const config: NoticeChannelsConfig = {};
  const [clientId, clientSecret, signingSecret, encryptionKey] = [v('SLACK_CLIENT_ID'), v('SLACK_CLIENT_SECRET'), v('SLACK_SIGNING_SECRET'), v('SLACK_ENCRYPTION_KEY')];
  if (clientId && clientSecret && signingSecret && encryptionKey) config.slack = { clientId, clientSecret, signingSecret, encryptionKey };
  const [appId, appPassword, installUrl] = [v('TEAMS_APP_ID'), v('TEAMS_APP_PASSWORD'), v('TEAMS_APP_INSTALL_URL')];
  if (appId && appPassword && installUrl) config.teams = { appId, appPassword, tenantId: v('TEAMS_APP_TENANT_ID'), installUrl };
  const [botToken, secretToken, userName] = [v('TELEGRAM_BOT_TOKEN'), v('TELEGRAM_WEBHOOK_SECRET_TOKEN'), v('TELEGRAM_BOT_USERNAME')];
  if (botToken && secretToken && userName) config.telegram = { botToken, secretToken, userName };
  const [discordId, discordSecret, discordToken] = [v('DISCORD_CLIENT_ID'), v('DISCORD_CLIENT_SECRET'), v('DISCORD_BOT_TOKEN')];
  if (discordId && discordSecret && discordToken) config.discord = { clientId: discordId, clientSecret: discordSecret, botToken: discordToken };
  return config;
}

/** Slack scopes: post to a rep's DM with the app. Who the rep is comes with the sign-in; the adapter reads names with users:read. */
export const SLACK_SCOPES = ['chat:write', 'im:write', 'users:read'];
export const SLACK_CALLBACK_PATH = '/notices/slack/callback';
export const DISCORD_CALLBACK_PATH = '/notices/discord/callback';
/** The chat apps linked by a sign-in page; the others by a code sent to their bot. */
export type SignInPlatform = 'slack' | 'discord';
/** Where the web app hands a sign-in's answer back, with the signed-in person's session. */
export const noticeFinishPath = (platform: SignInPlatform) => `/notices/${platform}/finish`;
/** The web app's page a callback goes on to. */
export const noticeFinishPage = (platform: SignInPlatform) => `/app/connections/${platform}/finish`;
const DISCORD_API = 'https://discord.com/api/v10';
/** Discord refuses a bot's message to someone it shares no server with. */
const NO_SHARED_SERVER = 50278;
/** Discord refuses it too when the person takes no messages from the server's members. */
const MESSAGES_OFF = 50007;
/** Discord's own number for why it refused a call, from the adapter's error. */
const discordCode = (error: unknown): unknown => ((error as { originalError?: { code?: unknown } } | null)?.originalError ?? {}).code;
/** A link code works for 30 minutes. */
export const LINK_TTL_MS = 30 * 60_000;

export interface NoticeChannel {
  platform: NoticePlatform;
  label: string | null;
  createdAt: string;
}

/** What a rep does next to link a platform. */
export type ConnectStep =
  | { kind: 'redirect'; url: string }
  /** Open the bot and send it the code (Telegram's link sends it by itself). */
  | { kind: 'code'; url: string; code: string };

/** A chat app's answer to a sign-in. `addedToServer`: Discord's, once Prepwon was added to a server. */
export interface SignInAnswer {
  state: string;
  code: string;
  addedToServer?: boolean;
}

export interface NoticeChannelsDeps {
  control: ControlDb;
  config: NoticeChannelsConfig;
  /** The Chat SDK's working state: message dedup and locks. */
  state: StateAdapter;
  /** The server's public URL (Slack's sign-in comes back here). */
  publicUrl: string;
  /** The web app, where notice links and the Slack sign-in land. */
  appUrl: string;
  now?: () => Date;
}

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
/** A code a rep can type: 8 characters, no look-alikes. */
function linkCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(randomBytes(8), (b) => alphabet[b % alphabet.length]).join('');
}

export function noticeChannels(deps: NoticeChannelsDeps) {
  const { control, config } = deps;
  const now = deps.now ?? (() => new Date());
  const slackKey = config.slack ? decodeKey(config.slack.encryptionKey) : null;

  async function slackInstall(teamId: string): Promise<SlackInstallation | null> {
    const r = (await control.client.execute({ sql: 'SELECT * FROM slack_installs WHERE team_id = ?', args: [teamId] })).rows[0];
    if (!r || !slackKey) return null;
    return {
      botToken: decryptToken(JSON.parse(String(r.bot_token)) as EncryptedTokenData, slackKey),
      botUserId: (r.bot_user_id as string | null) ?? undefined,
      teamName: (r.team_name as string | null) ?? undefined,
      isEnterpriseInstall: Number(r.enterprise_install) === 1,
    };
  }

  const adapters: Partial<{ slack: SlackAdapter; teams: TeamsAdapter; telegram: TelegramAdapter; discord: DiscordAdapter }> = {};
  if (config.slack) {
    adapters.slack = createSlackAdapter({
      clientId: config.slack.clientId,
      clientSecret: config.slack.clientSecret,
      signingSecret: config.slack.signingSecret,
      encryptionKey: config.slack.encryptionKey,
      apiUrl: config.slack.apiUrl,
      installationProvider: { getInstallation: (id) => slackInstall(id) },
    });
  }
  if (config.teams) {
    adapters.teams = createTeamsAdapter({
      appId: config.teams.appId,
      ...(config.teams.token ? { token: config.teams.token } : { appPassword: config.teams.appPassword }),
      appTenantId: config.teams.tenantId,
      apiUrl: config.teams.apiUrl,
      webhookVerifier: config.teams.webhookVerifier,
    });
  }
  if (config.telegram) {
    adapters.telegram = createTelegramAdapter({
      botToken: config.telegram.botToken,
      secretToken: config.telegram.secretToken,
      userName: config.telegram.userName,
      apiUrl: config.telegram.apiUrl,
      mode: 'webhook',
      // Prepwon keeps no chat history; the bot only reads link codes.
      persistThreadHistory: false,
    });
  }
  const discordApi = config.discord?.apiUrl ?? DISCORD_API;
  const discordSignIn = config.discord && new OAuth2Client(config.discord.clientId, config.discord.clientSecret, `${deps.publicUrl}${DISCORD_CALLBACK_PATH}`);
  if (config.discord) {
    adapters.discord = createDiscordAdapter({
      applicationId: config.discord.clientId,
      botToken: config.discord.botToken,
      apiUrl: discordApi,
      // The bot only sends: no route takes Discord's webhooks, and any that came would be refused.
      webhookVerifier: () => false,
    });
  }
  const platforms = NOTICE_PLATFORMS.filter((p) => adapters[p]);
  const chat = platforms.length ? new Chat({ userName: 'prepwon', adapters: adapters as Record<string, Adapter>, state: deps.state, logger: 'warn' }) : null;

  async function save(orgId: string, userId: string, platform: NoticePlatform, destination: string, install: string | null, label: string | null) {
    const db = await control.openOrgDb(orgId);
    await db.execute({
      sql: `INSERT INTO notice_channels (user_id, platform, destination, install, label, created_at) VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT (user_id, platform) DO UPDATE SET destination = excluded.destination, install = excluded.install, label = excluded.label, created_at = excluded.created_at`,
      args: [userId, platform, destination, install, label, now().toISOString()],
    });
  }

  /** A one-time code that links a platform to this rep. */
  async function newCode(orgId: string, userId: string, platform: NoticePlatform): Promise<string> {
    const code = linkCode();
    await control.client.execute({
      sql: 'INSERT INTO notice_links (code_hash, org_id, user_id, platform, expires_at) VALUES (?, ?, ?, ?, ?)',
      args: [sha256(code), orgId, userId, platform, new Date(now().getTime() + LINK_TTL_MS).toISOString()],
    });
    return code;
  }

  /** Discord's sign-in: `identify` says who the person is; `bot` also adds Prepwon to a server they manage. */
  const discordUrl = (state: string, scopes: string[]) => discordSignIn!.createAuthorizationURL('https://discord.com/oauth2/authorize', state, scopes).toString();

  /**
   * Uses a link code once: who it was made for, or null when unknown, used or
   * expired. With `userId`, only that person can use it, and a try by anyone
   * else leaves it unused.
   */
  async function redeem(code: string, platform: NoticePlatform, userId?: string): Promise<{ orgId: string; userId: string } | null> {
    const r = (
      await control.client.execute({
        sql: `DELETE FROM notice_links WHERE code_hash = ? AND platform = ?${userId ? ' AND user_id = ?' : ''} RETURNING org_id, user_id, expires_at`,
        args: [sha256(code.trim().toUpperCase()), platform, ...(userId ? [userId] : [])],
      })
    ).rows[0];
    if (!r || String(r.expires_at) < now().toISOString()) return null;
    return { orgId: String(r.org_id), userId: String(r.user_id) };
  }

  /** The first message in a linked chat. It names the company, so a person led into linking someone else's notices sees whose they are. */
  async function connectedText(orgId: string): Promise<string> {
    const org = await control.getOrg(orgId);
    return `Connected. ${org ? `Prepwon notices for ${org.name}` : 'Your Prepwon notices'} come here now.`;
  }

  /** A rep sent the Teams or Telegram bot their code; `reply` posts back to that chat. */
  async function linkFromCode(platform: 'teams' | 'telegram', text: string, channelId: string, author: Author, reply: (text: string) => Promise<unknown>) {
    const code = text.trim().split(/\s+/)[0] ?? '';
    const who = code ? await redeem(code, platform) : null;
    if (!who) {
      await reply(`Open Prepwon, go to Connections, choose Connect ${PLATFORM_NAMES[platform]}, and send the code it shows you here.`);
      return;
    }
    await save(who.orgId, who.userId, platform, channelId, null, author.fullName || author.userName || null);
    await reply(await connectedText(who.orgId));
  }

  if (chat) {
    chat.onDirectMessage(async (thread, message) => {
      if (thread.adapter.name === 'teams' || thread.adapter.name === 'telegram') await linkFromCode(thread.adapter.name, message.text, thread.channelId, message.author, (t) => thread.post(t));
    });
    // Telegram marks the Start button's "/start <code>" as a command, which never arrives as a direct message.
    chat.onSlashCommand('/start', async (event) => {
      if (event.adapter.name === 'telegram') await linkFromCode('telegram', event.text, event.channel.id, event.user, (t) => event.channel.post(t));
    });
  }

  return {
    platforms,
    chat,

    /** Starts linking a platform for a rep. */
    async connect(orgId: string, userId: string, platform: NoticePlatform): Promise<ConnectStep> {
      if (!adapters[platform]) throw new Error(`${PLATFORM_NAMES[platform]} is not set up on this server`);
      const code = await newCode(orgId, userId, platform);
      if (platform === 'discord') return { kind: 'redirect', url: discordUrl(code, ['identify']) };
      if (platform === 'slack') {
        const url = new URL('https://slack.com/oauth/v2/authorize');
        url.searchParams.set('client_id', config.slack!.clientId);
        url.searchParams.set('scope', SLACK_SCOPES.join(','));
        url.searchParams.set('redirect_uri', `${deps.publicUrl}${SLACK_CALLBACK_PATH}`);
        url.searchParams.set('state', code);
        return { kind: 'redirect', url: url.toString() };
      }
      if (platform === 'telegram') return { kind: 'code', code, url: `https://t.me/${config.telegram!.userName}?start=${code}` };
      return { kind: 'code', code, url: config.teams!.installUrl };
    },

    /**
     * Slack's answer to the app install: keeps the workspace's bot token and
     * links the DM of the person who signed in to Slack. Slack names them, so
     * their Slack email need not be the one they use in Prepwon. Only `userId`,
     * who started the sign-in, can finish it.
     */
    async finishSlack(answer: SignInAnswer, userId: string): Promise<{ linked: boolean; reason?: string }> {
      const slack = adapters.slack;
      if (!slack || !slackKey) return { linked: false, reason: 'unavailable' };
      const who = await redeem(answer.state, 'slack', userId);
      if (!who) return { linked: false, reason: 'expired' };
      // The adapter's own callback drops `authed_user`, who installed the app.
      const granted = await new WebClient(undefined, { slackApiUrl: config.slack!.apiUrl }).oauth.v2.access({
        client_id: config.slack!.clientId,
        client_secret: config.slack!.clientSecret,
        code: answer.code,
        redirect_uri: `${deps.publicUrl}${SLACK_CALLBACK_PATH}`,
      });
      const enterprise = Boolean(granted.is_enterprise_install);
      const teamId = enterprise ? granted.enterprise?.id : granted.team?.id;
      const [botToken, botUserId, person] = [granted.access_token, granted.bot_user_id, granted.authed_user?.id];
      const teamName = granted.team?.name ?? granted.enterprise?.name ?? null;
      if (!teamId || !botToken || !person) throw new Error('Slack answered without the workspace, its token or the person');
      await control.client.execute({
        sql: `INSERT INTO slack_installs (team_id, bot_token, bot_user_id, team_name, enterprise_install, updated_at) VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT (team_id) DO UPDATE SET bot_token = excluded.bot_token, bot_user_id = excluded.bot_user_id, team_name = excluded.team_name,
                enterprise_install = excluded.enterprise_install, updated_at = excluded.updated_at`,
        args: [teamId, JSON.stringify(encryptToken(botToken, slackKey)), botUserId ?? null, teamName, enterprise ? 1 : 0, now().toISOString()],
      });
      // Webhooks initialize the Chat SDK by themselves; a sign-in or a send outside one must do it first.
      await chat!.initialize();
      const dm = await slack.withBotToken(botToken, () => chat!.openDM(person), { installationId: teamId, botUserId });
      await save(who.orgId, who.userId, 'slack', dm.channelId, teamId, teamName);
      return { linked: true };
    },

    /**
     * Discord's answer to the sign-in: sends the person a first direct message
     * and links it. Discord lets the bot write only to someone it shares a
     * server with, so a person it shares none with goes on (`next`) to add
     * Prepwon to one of theirs, and comes back here. Only `userId`, who started
     * the sign-in, can finish it.
     */
    async finishDiscord(answer: SignInAnswer, userId: string): Promise<{ linked: boolean; reason?: string; next?: string }> {
      const discord = adapters.discord;
      if (!discord || !discordSignIn) return { linked: false, reason: 'unavailable' };
      const who = await redeem(answer.state, 'discord', userId);
      if (!who) return { linked: false, reason: 'expired' };
      const tokens = await discordSignIn.validateAuthorizationCode(`${discordApi}/oauth2/token`, answer.code, null);
      const res = await fetch(`${discordApi}/users/@me`, { headers: { authorization: `Bearer ${tokens.accessToken()}` } });
      if (!res.ok) throw new Error(`Discord did not say who signed in (${res.status})`);
      const person = (await res.json()) as { id: string; username: string; global_name?: string | null };
      await chat!.initialize();
      try {
        const dm = await discord.openDM(person.id);
        await chat!.channel(dm).post(await connectedText(who.orgId));
        await save(who.orgId, who.userId, 'discord', dm, null, person.global_name || person.username);
        return { linked: true };
      } catch (error) {
        const code = discordCode(error);
        if (code === MESSAGES_OFF) return { linked: false, reason: 'blocked' };
        // They just added Prepwon to a server, so asking again would go round in circles.
        if (code !== NO_SHARED_SERVER || answer.addedToServer) throw error;
        return { linked: false, next: discordUrl(await newCode(who.orgId, who.userId, 'discord'), ['identify', 'bot']) };
      }
    },

    /** Telegram's and Teams' webhooks: the bots read link codes. */
    webhook(platform: 'teams' | 'telegram', request: Request, waitUntil?: (task: Promise<unknown>) => void): Promise<Response> {
      if (!chat || !adapters[platform]) return Promise.resolve(Response.json({ error: 'unavailable' }, { status: 503 }));
      return chat.webhooks[platform]!(request, waitUntil ? { waitUntil } : undefined);
    },

    /** The rep's linked platforms. */
    async list(orgId: string, userId: string): Promise<NoticeChannel[]> {
      const db = await control.openOrgDb(orgId);
      const { rows } = await db.execute({ sql: 'SELECT platform, label, created_at FROM notice_channels WHERE user_id = ? ORDER BY platform', args: [userId] });
      return rows.map((r) => ({ platform: r.platform as NoticePlatform, label: (r.label as string | null) ?? null, createdAt: String(r.created_at) }));
    },

    async remove(orgId: string, userId: string, platform: NoticePlatform): Promise<boolean> {
      const db = await control.openOrgDb(orgId);
      const r = await db.execute({ sql: 'DELETE FROM notice_channels WHERE user_id = ? AND platform = ? RETURNING platform', args: [userId, platform] });
      return Boolean(r.rows[0]);
    },

    /** Copies a notice to each linked platform of its reps (every member when it is org-wide). A failed copy is logged, never thrown. */
    async send(orgId: string, notice: NewNotice): Promise<{ sent: number; failed: number }> {
      if (!chat) return { sent: 0, failed: 0 };
      await chat.initialize();
      const db = await control.openOrgDb(orgId);
      const { rows } = await db.execute(
        notice.userId
          ? { sql: 'SELECT user_id, platform, destination, install FROM notice_channels WHERE user_id = ?', args: [notice.userId] }
          : 'SELECT user_id, platform, destination, install FROM notice_channels',
      );
      const members = new Set((await teamStore(control.client).members(orgId)).map((m) => m.userId));
      const link = notice.link ? new URL(notice.link, deps.appUrl).toString() : null;
      const card = Card({ children: [CardText(notice.text), ...(link ? [Actions([LinkButton({ url: link, label: 'Open In Prepwon' })])] : [])] });
      let sent = 0;
      let failed = 0;
      for (const r of rows) {
        const platform = r.platform as NoticePlatform;
        // A rep who left the company gets nothing more.
        if (!members.has(String(r.user_id)) || !adapters[platform]) continue;
        try {
          const post = () => chat.channel(String(r.destination)).post(card);
          if (platform === 'slack') {
            const install = r.install ? await slackInstall(String(r.install)) : null;
            if (!install) throw new Error('The Slack app is no longer installed in that workspace');
            await adapters.slack!.withBotToken(install.botToken, post, { installationId: String(r.install), botUserId: install.botUserId });
          } else await post();
          sent++;
        } catch (error) {
          failed++;
          console.warn(`[NOTICES] ${platform} copy failed for ${r.user_id}: ${errorText(error)}`);
        }
      }
      return { sent, failed };
    },
  };
}

export type NoticeChannels = ReturnType<typeof noticeChannels>;
