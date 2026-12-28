/**
 * Notice copies in Slack, Microsoft Teams, Telegram and Discord through the real Chat SDK
 * adapters. Each platform's API is a fake HTTP server on localhost (the adapters'
 * `apiUrl`), which records every call; inbound Telegram and Teams messages go
 * through the server's webhook handler like the platforms send them.
 */
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

import { MastraStateAdapter } from '@mastra/core/channels';
import { LibSQLStore } from '@mastra/libsql';
import { afterEach, describe, expect, it } from 'vitest';

import { noticeChannels, type NoticeChannels, type NoticeChannelsConfig, noticeChannelsConfigFromEnv } from '../src/notices/channels.ts';
import { appNotifier } from '../src/notices/store.ts';
import { PUBLIC_URL, signIn, tempDir, testServer, tick } from './helpers.ts';

const APP_URL = 'https://app.prepwon.test';
/** Teams' client decodes its token as a JWT; this one is unsigned and never sent anywhere real. */
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const FAKE_JWT = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ aud: 'https://api.botframework.com', appid: 'teams-app', exp: 4_102_444_800 })}.sig`;
const TELEGRAM_SECRET = 'telegram-secret-token';
/** 32 bytes, base64: what SLACK_ENCRYPTION_KEY holds. */
const SLACK_KEY = Buffer.alloc(32, 7).toString('base64');

interface Call {
  method: string;
  path: string;
  body: string;
}

/** Discord's refusal of a message, with its own error number. */
class Refused extends Error {
  constructor(readonly code: number) {
    super('Cannot send messages to this user');
  }
}

/** A fake platform API: answers by path and records every request. */
async function fakeApi(answer: (path: string, body: string) => unknown) {
  const calls: Call[] = [];
  const read = (req: IncomingMessage) =>
    new Promise<string>((resolve) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => resolve(body));
    });
  const server = createServer(async (req, res) => {
    const body = await read(req);
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    calls.push({ method: req.method ?? 'GET', path, body });
    const out = answer(path, body);
    const refused = out instanceof Refused;
    const status = out === undefined ? 404 : refused ? 403 : out instanceof Error ? 500 : 200;
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(refused ? { message: out.message, code: out.code } : out instanceof Error ? { ok: false, error: out.message } : (out ?? { ok: false, error: 'not_found' })));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  afterEach(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, calls };
}

const telegramAnswer = (fail: { send?: boolean }) => (path: string, body: string) => {
  if (path.endsWith('/getMe')) return { ok: true, result: { id: 999, is_bot: true, first_name: 'Prepwon', username: 'prepwon_test_bot' } };
  if (path.endsWith('/sendMessage')) {
    if (fail.send) return new Error('Too Many Requests');
    const sent = JSON.parse(body || '{}');
    return { ok: true, result: { message_id: 7, date: 1_700_000_000, chat: { id: Number(sent.chat_id), type: 'private' }, text: sent.text } };
  }
  return { ok: true, result: true };
};

const slackAnswer = (path: string) => {
  if (path.endsWith('/oauth.v2.access'))
    return { ok: true, access_token: 'xoxb-test-token', token_type: 'bot', bot_user_id: 'UBOT', app_id: 'A1', team: { id: 'T1', name: 'Acme Workspace' }, authed_user: { id: 'U1' }, enterprise: null, is_enterprise_install: false };
  if (path.endsWith('/conversations.open')) return { ok: true, channel: { id: 'D1' } };
  if (path.endsWith('/chat.postMessage')) return { ok: true, channel: 'D1', ts: '1700000000.000100', message: { ts: '1700000000.000100' } };
  if (path.endsWith('/auth.test')) return { ok: true, user_id: 'UBOT', team_id: 'T1' };
  return { ok: true };
};

const teamsAnswer = (path: string) => {
  if (/\/v3\/conversations\/[^/]+\/activities/.test(path)) return { id: 'act-1' };
  if (path.endsWith('/v3/conversations')) return { id: 'a:conv-1' };
  return {};
};

/** `refuse`: the error number Discord answers messages with, while set. */
const discordAnswer = (discord: { refuse?: number }) => (path: string) => {
  if (path.endsWith('/oauth2/token')) return { access_token: 'person-token', token_type: 'Bearer', expires_in: 604_800, scope: 'identify' };
  if (path.endsWith('/users/@me')) return { id: '80351110224678912', username: 'samr', global_name: 'Sam Rivera' };
  if (path.endsWith('/users/@me/channels')) return { id: '319674150115610528', type: 1 };
  if (path.endsWith('/messages')) return discord.refuse ? new Refused(discord.refuse) : { id: '1', channel_id: '319674150115610528', content: '' };
  return undefined;
};

async function setup(options: { telegramFails?: boolean } = {}) {
  const dir = tempDir();
  const telegram = await fakeApi(telegramAnswer({ send: options.telegramFails }));
  const slack = await fakeApi(slackAnswer);
  const teams = await fakeApi(teamsAnswer);
  const discordState: { refuse?: number } = {};
  const discord = await fakeApi(discordAnswer(discordState));
  const config: NoticeChannelsConfig = {
    slack: { clientId: 'slack-client', clientSecret: 'slack-secret', signingSecret: 'slack-signing', encryptionKey: SLACK_KEY, apiUrl: `${slack.url}/api/` },
    teams: { appId: 'teams-app', installUrl: 'https://teams.microsoft.com/l/app/teams-app', apiUrl: teams.url, token: async () => FAKE_JWT, webhookVerifier: () => true },
    telegram: { botToken: '123:abc', secretToken: TELEGRAM_SECRET, userName: 'prepwon_test_bot', apiUrl: telegram.url },
    discord: { clientId: 'discord-client', clientSecret: 'discord-secret', botToken: 'discord-bot-token', apiUrl: discord.url },
  };
  const storage = new LibSQLStore({ id: 'notices-test', url: `file:${join(dir, 'mastra.db')}` });
  await storage.init();
  const memory = (await storage.getStore('memory'))!;
  let clock = new Date('2026-12-17T10:00:00Z');
  let channels!: NoticeChannels;
  const server = await testServer({
    appUrl: APP_URL,
    noticeChannels: (control) =>
      (channels = noticeChannels({ control, config, state: new MastraStateAdapter(memory), publicUrl: PUBLIC_URL, appUrl: APP_URL, now: () => clock })),
  });
  const org = await server.control.createOrg({ name: 'Acme Automation', website: 'https://www.acme-automation.test' });
  const owner = await signIn(server, 'owner@acme-automation.test', 'Olive Owner');
  const rep = await signIn(server, 'sam@acme-automation.test', 'Sam Rivera');
  await server.control.addMember(org.id, owner.userId, 'owner');
  await server.control.addMember(org.id, rep.userId, 'member');

  const api = (who: { cookie: string }, method: string, path = '') =>
    server.handlers.noticeChannels(
      new Request(`${PUBLIC_URL}/orgs/${org.id}/notice-channels${path}`, { method, headers: { cookie: who.cookie, origin: PUBLIC_URL } }),
      org.id,
      path.split('/')[1] || undefined,
      path.endsWith('/connect') ? 'connect' : undefined,
    );
  const connect = async (who: { cookie: string }, platform: string) => {
    const res = await api(who, 'POST', `/${platform}/connect`);
    expect(res.status).toBe(200);
    return (await res.json()) as { kind: string; url: string; code?: string };
  };
  const linked = async (who: { cookie: string }) => ((await (await api(who, 'GET')).json()) as { channels: { platform: string; label: string | null }[] }).channels;

  /** Waits for the Chat SDK's background handling of a webhook. */
  const settle = async () => {
    for (let i = 0; i < 20; i++) {
      await tick();
      await new Promise((r) => setTimeout(r, 10));
    }
  };
  /** Slack's or Discord's answer comes to the server, goes on to the web app, and is posted back with a session. Answers where the person lands. */
  const signedInAt = async (platform: 'slack' | 'discord', state: string, who: { cookie: string } | null = rep, extra = '') => {
    const res = await server.handlers.noticeCallback(new Request(`${PUBLIC_URL}/notices/${platform}/callback?code=${platform}-code&state=${state}${extra}`), platform);
    expect(res.status).toBe(302);
    const to = new URL(res.headers.get('location')!);
    if (to.pathname !== `/app/connections/${platform}/finish`) return to.toString();
    const done = await server.handlers.noticeFinish(
      new Request(`${PUBLIC_URL}/notices/${platform}/finish`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: PUBLIC_URL, ...(who && { cookie: who.cookie }) },
        body: JSON.stringify({ state: to.searchParams.get('state'), code: to.searchParams.get('code'), ...(to.searchParams.has('added') && { addedToServer: true }) }),
      }),
      platform,
    );
    if (done.status !== 200) return done.status;
    const { result, next } = (await done.json()) as { result?: string; next?: string };
    return next ?? `${APP_URL}/app/connections?${platform}=${result}`;
  };
  let update = 1;
  const telegramMessage = async (text: string, secret = TELEGRAM_SECRET) => {
    const body = {
      update_id: update++,
      // Telegram marks a leading command in every real message.
      message: { message_id: update, date: 1_700_000_000, text, ...(text.startsWith('/') && { entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0]!.length }] }), chat: { id: 555, type: 'private', first_name: 'Sam' }, from: { id: 555, is_bot: false, first_name: 'Sam', last_name: 'Rivera', username: 'samr' } },
    };
    const res = await server.handlers.noticeWebhook(
      new Request(`${PUBLIC_URL}/notices/telegram/webhook`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': secret },
        body: JSON.stringify(body),
      }),
      'telegram',
    );
    await settle();
    return res.status;
  };
  const teamsMessage = async (text: string) => {
    const body = {
      type: 'message',
      id: `act-in-${update++}`,
      timestamp: '2026-12-17T10:00:00.000Z',
      channelId: 'msteams',
      serviceUrl: teams.url,
      text,
      from: { id: '29:user-1', name: 'Sam Rivera', aadObjectId: 'aad-1' },
      recipient: { id: '28:teams-app', name: 'Prepwon' },
      conversation: { id: 'a:conv-1', conversationType: 'personal', tenantId: 'tenant-1' },
      channelData: { tenant: { id: 'tenant-1' } },
    };
    const res = await server.handlers.noticeWebhook(
      new Request(`${PUBLIC_URL}/notices/teams/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer test' }, body: JSON.stringify(body) }),
      'teams',
    );
    await settle();
    return res.status;
  };
  const notify = (notice: Parameters<ReturnType<typeof appNotifier>>[1]) => appNotifier(server.control, { send: (o, n) => channels.send(o, n) })(org.id, notice);

  return {
    server,
    org,
    owner,
    rep,
    telegram,
    slack,
    teams,
    discord,
    discordState,
    api,
    connect,
    linked,
    telegramMessage,
    teamsMessage,
    signedInAt,
    notify,
    channels: () => channels,
    later: (ms: number) => (clock = new Date(clock.getTime() + ms)),
  };
}

const sent = (calls: Call[], suffix: string) => calls.filter((c) => c.path.endsWith(suffix));

describe('notices in chat apps', () => {
  it('links Telegram by the start code and copies each notice there with a link to the app', async () => {
    const t = await setup();
    const step = await t.connect(t.rep, 'telegram');
    expect(step.kind).toBe('code');
    expect(step.code).toMatch(/^[A-Z2-9]{8}$/);
    expect(step.url).toBe(`https://t.me/prepwon_test_bot?start=${step.code}`);

    expect(await t.telegramMessage(`/start ${step.code}`)).toBe(200);
    expect(sent(t.telegram.calls, '/sendMessage').map((c) => JSON.parse(c.body).text)).toEqual(['Connected. Prepwon notices for Acme Automation come here now.']);
    expect(await t.linked(t.rep)).toEqual([expect.objectContaining({ platform: 'telegram' })]);
    expect(await t.linked(t.owner)).toEqual([]);

    await t.notify({ userId: t.rep.userId, kind: 'notes_ready', text: 'Notes from your call are ready.', link: '/app/report/bk1' });
    const copy = JSON.parse(sent(t.telegram.calls, '/sendMessage').at(-1)!.body);
    expect(String(copy.chat_id)).toBe('555');
    expect(copy.text).toContain('Notes from your call are ready');
    expect(JSON.stringify(copy.reply_markup)).toContain(`${APP_URL}/app/report/bk1`);
    expect(JSON.stringify(copy.reply_markup)).toContain('Open In Prepwon');

    // A notice for another rep is not copied here.
    const before = t.telegram.calls.length;
    await t.notify({ userId: t.owner.userId, kind: 'notes_ready', text: 'For the owner.', link: null });
    expect(t.telegram.calls.length).toBe(before);
  });

  it('uses a code once, refuses an expired one and a webhook without the secret', async () => {
    const t = await setup();
    const first = await t.connect(t.rep, 'telegram');
    await t.telegramMessage(`/start ${first.code}`);
    // The same code again is refused.
    await t.telegramMessage(`/start ${first.code}`);
    expect(sent(t.telegram.calls, '/sendMessage').map((c) => JSON.parse(c.body).text)).toEqual([
      'Connected. Prepwon notices for Acme Automation come here now.',
      'Open Prepwon, go to Connections, choose Connect Telegram, and send the code it shows you here.',
    ]);

    // An expired code links nothing.
    await t.api(t.rep, 'DELETE', '/telegram');
    const typed = await t.connect(t.rep, 'telegram');
    await t.telegramMessage(typed.code!);
    expect(await t.linked(t.rep)).toHaveLength(1);
    await t.api(t.rep, 'DELETE', '/telegram');
    const late = await t.connect(t.rep, 'telegram');
    t.later(31 * 60_000);
    await t.telegramMessage(late.code!);
    expect(await t.linked(t.rep)).toEqual([]);

    // Telegram's secret header is checked.
    const fresh = await t.connect(t.rep, 'telegram');
    expect(await t.telegramMessage(fresh.code!, 'wrong-secret')).toBe(401);
    expect(await t.linked(t.rep)).toEqual([]);
  });

  it('keeps the notice in the app when the copy fails', async () => {
    const t = await setup({ telegramFails: true });
    const step = await t.connect(t.rep, 'telegram');
    await t.telegramMessage(`/start ${step.code}`);
    // Linking succeeded even though the bot's reply failed.
    expect(await t.linked(t.rep)).toHaveLength(1);
    const result = await t.channels().send(t.org.id, { userId: t.rep.userId, kind: 'notes_ready', text: 'Notes ready.', link: '/app/calls' });
    expect(result).toEqual({ sent: 0, failed: 1 });
    await t.notify({ userId: t.rep.userId, kind: 'notes_ready', text: 'Notes ready.', link: '/app/calls' });
    const res = await t.server.handlers.notices(new Request(`${PUBLIC_URL}/orgs/${t.org.id}/notices`, { headers: { cookie: t.rep.cookie } }), t.org.id);
    expect(((await res.json()) as { notices: { text: string }[] }).notices.map((n) => n.text)).toEqual(['Notes ready.']);
  });

  it('links Teams by the code sent to the bot and posts notices to that chat', async () => {
    const t = await setup();
    const step = await t.connect(t.rep, 'teams');
    expect(step).toEqual({ kind: 'code', code: expect.stringMatching(/^[A-Z2-9]{8}$/), url: 'https://teams.microsoft.com/l/app/teams-app' });
    expect(await t.teamsMessage(step.code!)).toBe(200);
    expect(await t.linked(t.rep)).toEqual([expect.objectContaining({ platform: 'teams', label: 'Sam Rivera' })]);

    expect(t.teams.calls.map((c) => c.body).join()).toContain('Connected. Prepwon notices for Acme Automation come here now.');

    await t.notify({ userId: null, kind: 'calendar_disconnected', text: 'Your calendar disconnected.', link: '/app/calendar' });
    const posts = t.teams.calls.filter((c) => /\/v3\/conversations\/.+\/activities/.test(c.path));
    expect(posts.length).toBeGreaterThanOrEqual(2);
    const card = posts.at(-1)!.body;
    expect(card).toContain('Your calendar disconnected.');
    expect(card).toContain(`${APP_URL}/app/calendar`);
  });

  it('installs the Slack app and posts notices to the DM of the person who signed in, whatever their Slack email', async () => {
    const t = await setup();
    const step = await t.connect(t.rep, 'slack');
    expect(step.kind).toBe('redirect');
    const authorize = new URL(step.url);
    expect(authorize.origin + authorize.pathname).toBe('https://slack.com/oauth/v2/authorize');
    expect(authorize.searchParams.get('redirect_uri')).toBe(`${PUBLIC_URL}/notices/slack/callback`);
    expect(authorize.searchParams.get('scope')).toBe('chat:write,im:write,users:read');
    const state = authorize.searchParams.get('state')!;

    expect(await t.signedInAt('slack', state)).toBe(`${APP_URL}/app/connections?slack=connected`);
    // The bot token is stored encrypted.
    const install = (await t.server.control.client.execute("SELECT bot_token, team_name FROM slack_installs WHERE team_id = 'T1'")).rows[0]!;
    expect(install.team_name).toBe('Acme Workspace');
    expect(String(install.bot_token)).not.toContain('xoxb-test-token');
    expect(sent(t.slack.calls, '/users.lookupByEmail')).toEqual([]);
    expect(sent(t.slack.calls, '/conversations.open')[0]!.body).toContain('U1');
    expect(await t.linked(t.rep)).toEqual([expect.objectContaining({ platform: 'slack', label: 'Acme Workspace' })]);

    await t.notify({ userId: t.rep.userId, kind: 'bot_joined', text: 'Your notetaker is in the call.', link: '/app/live/call-1' });
    const post = sent(t.slack.calls, '/chat.postMessage').at(-1)!.body;
    expect(decodeURIComponent(post)).toContain('channel=D1');
    expect(decodeURIComponent(post)).toContain(`${APP_URL}/app/live/call-1`);

    // The same state again lands on "expired".
    expect(await t.signedInAt('slack', state)).toBe(`${APP_URL}/app/connections?slack=expired`);
  });

  const discordReturn = async (t: Awaited<ReturnType<typeof setup>>, state: string, extra = '') => String(await t.signedInAt('discord', state, t.rep, extra));
  const stateOf = (url: string) => new URL(url).searchParams.get('state')!;

  it('lets only the person who started a Slack or Discord sign-in finish it', async () => {
    const t = await setup();
    const stranger = await signIn(t.server, 'stranger@elsewhere.test');
    for (const platform of ['slack', 'discord'] as const) {
      const state = stateOf((await t.connect(t.rep, platform)).url);
      // Someone else, a teammate, and a visitor who is not signed in.
      expect(await t.signedInAt(platform, state, stranger)).toBe(`${APP_URL}/app/connections?${platform}=expired`);
      expect(await t.signedInAt(platform, state, t.owner)).toBe(`${APP_URL}/app/connections?${platform}=expired`);
      expect(await t.signedInAt(platform, state, null)).toBe(401);
      expect(await t.linked(t.rep)).toEqual([]);
      expect(await t.linked(t.owner)).toEqual([]);
      // Their tries did not use it up.
      expect(await t.signedInAt(platform, state)).toBe(`${APP_URL}/app/connections?${platform}=connected`);
      await t.api(t.rep, 'DELETE', `/${platform}`);
    }
    expect(sent(t.slack.calls, '/oauth.v2.access')).toHaveLength(1);
    expect(sent(t.discord.calls, '/oauth2/token')).toHaveLength(1);
  });

  it('links Discord by sign-in with a first direct message and copies notices there', async () => {
    const t = await setup();
    const step = await t.connect(t.rep, 'discord');
    expect(step.kind).toBe('redirect');
    const authorize = new URL(step.url);
    expect(authorize.origin + authorize.pathname).toBe('https://discord.com/oauth2/authorize');
    expect(authorize.searchParams.get('client_id')).toBe('discord-client');
    expect(authorize.searchParams.get('scope')).toBe('identify');
    expect(authorize.searchParams.get('redirect_uri')).toBe(`${PUBLIC_URL}/notices/discord/callback`);

    expect(await discordReturn(t, stateOf(step.url))).toBe(`${APP_URL}/app/connections?discord=connected`);
    expect(sent(t.discord.calls, '/users/@me/channels')[0]!.body).toContain('80351110224678912');
    expect(sent(t.discord.calls, '/channels/319674150115610528/messages')[0]!.body).toContain('Connected. Prepwon notices for Acme Automation come here now.');
    expect(await t.linked(t.rep)).toEqual([expect.objectContaining({ platform: 'discord', label: 'Sam Rivera' })]);

    await t.notify({ userId: t.rep.userId, kind: 'notes_ready', text: 'Notes from your call are ready.', link: '/app/report/bk1' });
    const copy = sent(t.discord.calls, '/channels/319674150115610528/messages');
    expect(copy).toHaveLength(2);
    expect(copy[1]!.body).toContain('Notes from your call are ready.');
    expect(copy[1]!.body).toContain(`${APP_URL}/app/report/bk1`);
    expect(copy[1]!.body).toContain('Open In Prepwon');

    // The same state again lands on "expired".
    expect(await discordReturn(t, stateOf(step.url))).toBe(`${APP_URL}/app/connections?discord=expired`);
  });

  it('asks a person who shares no Discord server with the bot to add it to one, once', async () => {
    const t = await setup();
    t.discordState.refuse = 50278;
    const next = new URL(await discordReturn(t, stateOf((await t.connect(t.rep, 'discord')).url)));
    expect(next.origin + next.pathname).toBe('https://discord.com/oauth2/authorize');
    expect(next.searchParams.get('scope')).toBe('identify bot');
    expect(await t.linked(t.rep)).toEqual([]);

    // Added, and messages still refused: it says so instead of asking again.
    expect(await discordReturn(t, stateOf(next.toString()), '&guild_id=1')).toBe(`${APP_URL}/app/connections?discord=failed`);
    expect(await t.linked(t.rep)).toEqual([]);

    const again = new URL(await discordReturn(t, stateOf((await t.connect(t.rep, 'discord')).url)));
    t.discordState.refuse = undefined;
    expect(await discordReturn(t, stateOf(again.toString()), '&guild_id=1')).toBe(`${APP_URL}/app/connections?discord=connected`);
    expect(await t.linked(t.rep)).toHaveLength(1);
  });

  it('says when Discord blocks direct messages or the sign-in was cancelled', async () => {
    const t = await setup();
    t.discordState.refuse = 50007;
    expect(await discordReturn(t, stateOf((await t.connect(t.rep, 'discord')).url))).toBe(`${APP_URL}/app/connections?discord=blocked`);
    expect(await t.linked(t.rep)).toEqual([]);
    expect(await discordReturn(t, 'x', '&error=access_denied')).toBe(`${APP_URL}/app/connections?discord=failed`);
  });

  it('reads the Discord app from the environment only when every value is set', () => {
    const env = { DISCORD_CLIENT_ID: 'id', DISCORD_CLIENT_SECRET: 'secret', DISCORD_BOT_TOKEN: 'token' };
    expect(noticeChannelsConfigFromEnv(env).discord).toEqual({ clientId: 'id', clientSecret: 'secret', botToken: 'token' });
    expect(noticeChannelsConfigFromEnv({ ...env, DISCORD_BOT_TOKEN: ' ' }).discord).toBeUndefined();
  });

  it('stops copying to a rep who left the company, and only members manage links', async () => {
    const t = await setup();
    const step = await t.connect(t.rep, 'telegram');
    await t.telegramMessage(`/start ${step.code}`);
    await t.server.control.client.execute({ sql: 'DELETE FROM org_members WHERE org_id = ? AND user_id = ?', args: [t.org.id, t.rep.userId] });
    expect(await t.channels().send(t.org.id, { userId: t.rep.userId, kind: 'notes_ready', text: 'x', link: null })).toEqual({ sent: 0, failed: 0 });
    expect((await t.api(t.rep, 'GET')).status).toBe(404);
    const stranger = await signIn(t.server, 'stranger@elsewhere.test');
    expect((await t.api(stranger, 'POST', '/telegram/connect')).status).toBe(404);
  });
});
