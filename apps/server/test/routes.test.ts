import { describe, expect, it } from 'vitest';

import { apiRoutes, type Handlers } from '../src/app.ts';

describe('apiRoutes', () => {
  it('registers each handler as an open route that checks its own credential', async () => {
    const seen: string[] = [];
    const handlers: Handlers = {
      auth: async (req) => {
        seen.push(`auth ${req.url}`);
        return new Response(null, { status: 204 });
      },
      library: async (_req, orgId, kind, itemId) => {
        seen.push(`library ${orgId} ${kind} ${itemId ?? '-'}`);
        return new Response(null, { status: 200 });
      },
      company: async (_req, orgId, action) => {
        seen.push(`company ${orgId} ${action ?? '-'}`);
        return new Response(null, { status: 200 });
      },
      companyResearch: async () => {
        seen.push('company research');
        return new Response(null, { status: 200 });
      },
      calendars: async (_req, orgId, calendarId, action, eventId) => {
        seen.push(`calendars ${orgId} ${calendarId ?? '-'} ${action ?? '-'}${eventId ? ` ${eventId}` : ''}`);
        return new Response(null, { status: 200 });
      },
      calendarCallback: async () => {
        seen.push('calendar callback');
        return new Response(null, { status: 302 });
      },
      calendarFinish: async () => {
        seen.push('calendar finish');
        return new Response(null, { status: 200 });
      },
      recallWebhook: async () => {
        seen.push('recall webhook');
        return new Response(null, { status: 202 });
      },
      typedNotes: async (_req, orgId, bookingId) => {
        seen.push(`typed notes ${orgId} ${bookingId}`);
        return new Response(null, { status: 202 });
      },
      callAudio: async (_req, orgId, bookingId) => {
        seen.push(`call audio ${orgId} ${bookingId}`);
        return new Response(null, { status: 200 });
      },
      transcript: async (_req, orgId, callId) => {
        seen.push(`transcript ${orgId} ${callId}`);
        return new Response(null, { status: 200 });
      },
      call: async (_req, orgId, callId, action) => {
        seen.push(`call ${orgId} ${callId} ${action}`);
        return new Response(null, { status: 200 });
      },
      screen: async (_req, orgId, callId, stream) => {
        seen.push(`screen ${orgId} ${callId} ${stream}`);
        return new Response(null, { status: 200 });
      },
      followUp: async (_req, orgId, bookingId, action) => {
        seen.push(`follow-up ${orgId} ${bookingId} ${action ?? '-'}`);
        return new Response(null, { status: 200 });
      },
      audit: async (_req, orgId, bookingId, action) => {
        seen.push(`audit ${orgId} ${bookingId} ${action ?? '-'}`);
        return new Response(null, { status: 200 });
      },
      auditPublic: async (_req, orgId, bookingId) => {
        seen.push(`audit page ${orgId} ${bookingId}`);
        return new Response(null, { status: 200 });
      },
      rerunReport: async (_req, orgId, bookingId) => {
        seen.push(`rerun report ${orgId} ${bookingId}`);
        return new Response(null, { status: 202 });
      },
      addBot: async (_req, orgId, bookingId) => {
        seen.push(`add bot ${orgId} ${bookingId}`);
        return new Response(null, { status: 200 });
      },
      recordBy: async (_req, orgId, bookingId) => {
        seen.push(`record by ${orgId} ${bookingId}`);
        return new Response(null, { status: 200 });
      },
      startRecording: async (_req, orgId) => {
        seen.push(`start recording ${orgId}`);
        return new Response(null, { status: 201 });
      },
      moveRecording: async (_req, orgId, bookingId) => {
        seen.push(`move ${orgId} ${bookingId}`);
        return new Response(null, { status: 200 });
      },
      checkRecording: async (_req, orgId, recordingId) => {
        seen.push(`check recording ${orgId} ${recordingId}`);
        return new Response(null, { status: 200 });
      },
      nameRecording: async (_req, orgId, recordingId) => {
        seen.push(`name recording ${orgId} ${recordingId}`);
        return new Response(null, { status: 200 });
      },
      removeBookings: async (_req, orgId) => {
        seen.push(`remove calls ${orgId}`);
        return new Response(null, { status: 200 });
      },
      practice: async (_req, orgId, bookingId) => {
        seen.push(`practice ${orgId} ${bookingId}`);
        return new Response(null, { status: 201 });
      },
      rerunCallReview: async (_req, orgId, bookingId) => {
        seen.push(`call review ${orgId} ${bookingId}`);
        return new Response();
      },
      practiceIndustry: async (_req, orgId) => {
        seen.push(`practice industry ${orgId}`);
        return new Response(null, { status: 201 });
      },
      callRecording: async (req, orgId, bookingId) => {
        seen.push(`recording ${req.method} ${orgId} ${bookingId}`);
        return new Response(null, { status: 200 });
      },
      practiceAudio: async (req, orgId, practiceId) => {
        seen.push(`practice audio ${req.method} ${orgId} ${practiceId}`);
        return new Response(null, { status: 200 });
      },
      rerunPracticeReview: async (_req, orgId, practiceId) => {
        seen.push(`practice review ${orgId} ${practiceId}`);
        return new Response(null, { status: 202 });
      },
      beginPractice: async () => {
        seen.push('practice begin');
        return new Response('{}');
      },
      finishPractice: async () => {
        seen.push('practice finish');
        return new Response(null, { status: 200 });
      },
      noticeChannels: async (_req, orgId, platform, action) => {
        seen.push(`notice channels ${orgId} ${platform ?? '-'} ${action ?? '-'}`);
        return new Response(null, { status: 200 });
      },
      noticeCallback: async (_req, platform) => {
        seen.push(`${platform} callback`);
        return new Response(null, { status: 302 });
      },
      noticeFinish: async (_req, platform) => {
        seen.push(`${platform} finish`);
        return new Response(null, { status: 200 });
      },
      noticeWebhook: async (_req, platform) => {
        seen.push(`notice webhook ${platform}`);
        return new Response(null, { status: 200 });
      },
      usage: async (_req, orgId) => {
        seen.push(`usage ${orgId}`);
        return new Response(null, { status: 200 });
      },
      notices: async (_req, orgId) => {
        seen.push(`notices ${orgId}`);
        return new Response(null, { status: 200 });
      },
      followUpPublic: async (_req, orgId, bookingId, accept) => {
        seen.push(`follow-up page ${orgId} ${bookingId} ${accept}`);
        return new Response(null, { status: 200 });
      },
    };
    const metered: string[] = [];
    const routes = apiRoutes(handlers, (orgId) => {
      metered.push(orgId);
      return { before: async () => {}, after: async () => {} };
    });
    expect(routes.map((r) => [r.method, r.path, r.requiresAuth])).toEqual([
      ['ALL', '/api/auth/*', false],
      ['GET', '/orgs/:orgId/library', false],
      ['ALL', '/orgs/:orgId/playbooks', false],
      ['ALL', '/orgs/:orgId/playbooks/:itemId', false],
      ['ALL', '/orgs/:orgId/services', false],
      ['ALL', '/orgs/:orgId/services/:itemId', false],
      ['ALL', '/orgs/:orgId/company', false],
      ['GET', '/orgs/:orgId/calendars', false],
      ['POST', '/orgs/:orgId/calendars/connect', false],
      ['DELETE', '/orgs/:orgId/calendars/:calendarId', false],
      ['GET', '/orgs/:orgId/calendars/:calendarId/events', false],
      ['POST', '/orgs/:orgId/calendars/:calendarId/events/:eventId/skip', false],
      ['DELETE', '/orgs/:orgId/calendars/:calendarId/events/:eventId/skip', false],
      ['POST', '/orgs/:orgId/calendars/:calendarId/events/:eventId/sales', false],
      ['GET', '/calendar/oauth/callback', false],
      ['POST', '/recall/calendar', false],
      ['POST', '/orgs/:orgId/company/draft', false],
      ['POST', '/orgs/:orgId/company/approve', false],
      ['ALL', '/orgs/:orgId/company/look', false],
      ['POST', '/orgs/:orgId/company/look/read', false],
      ['POST', '/orgs/:orgId/calls/:callId/transcript', false],
      ['GET', '/orgs/:orgId/calls/:callId/live', false],
      ['GET', '/orgs/:orgId/calls/:callId/live/stream', false],
      ['POST', '/orgs/:orgId/calls/:callId/math', false],
      ['POST', '/orgs/:orgId/calls/:callId/better', false],
      ['GET', '/orgs/:orgId/calls/:callId/screen', false],
      ['GET', '/orgs/:orgId/calls/:callId/screen/stream', false],
      ['ALL', '/orgs/:orgId/follow-ups/:bookingId', false],
      ['POST', '/orgs/:orgId/follow-ups/:bookingId/draft', false],
      ['POST', '/orgs/:orgId/follow-ups/:bookingId/publish', false],
      ['POST', '/orgs/:orgId/follow-ups/:bookingId/email', false],
      ['POST', '/orgs/:orgId/follow-ups/:bookingId/paid', false],
      ['POST', '/orgs/:orgId/follow-ups/:bookingId/unpaid', false],
      ['GET', '/follow-up/:orgId/:bookingId', false],
      ['POST', '/follow-up/:orgId/:bookingId/accept', false],
      ['POST', '/orgs/:orgId/bookings/:bookingId/report', false],
      ['POST', '/orgs/:orgId/bookings/:bookingId/notes', false],
      ['POST', '/orgs/:orgId/bookings/:bookingId/bot', false],
      ['ALL', '/orgs/:orgId/bookings/:bookingId/practice', false],
      ['POST', '/orgs/:orgId/bookings/:bookingId/call-review', false],
      ['ALL', '/orgs/:orgId/bookings/:bookingId/recording', false],
      ['ALL', '/orgs/:orgId/practice', false],
      ['ALL', '/orgs/:orgId/practice/:practiceId/audio', false],
      ['POST', '/orgs/:orgId/practice/:practiceId/review', false],
      ['POST', '/practice/voice/begin', false],
      ['POST', '/practice/voice/finish', false],
      ['GET', '/orgs/:orgId/notices', false],
      ['GET', '/orgs/:orgId/notice-channels', false],
      ['DELETE', '/orgs/:orgId/notice-channels/:platform', false],
      ['POST', '/orgs/:orgId/notice-channels/:platform/connect', false],
      ['GET', '/orgs/:orgId/usage', false],
      ['GET', '/notices/slack/callback', false],
      ['GET', '/notices/discord/callback', false],
      ['POST', '/notices/teams/webhook', false],
      ['POST', '/notices/telegram/webhook', false],
      ['POST', '/orgs/:orgId/bookings/remove', false],
      ['GET', '/company/research', false],
      ['POST', '/company/research', false],
      ['ALL', '/orgs/:orgId/company/audit-fee', false],
      ['ALL', '/orgs/:orgId/company/keeps', false],
      ['ALL', '/orgs/:orgId/company/past-work', false],
      ['ALL', '/orgs/:orgId/company/opening', false],
      ['ALL', '/orgs/:orgId/audits/:bookingId', false],
      ['POST', '/orgs/:orgId/audits/:bookingId/make', false],
      ['POST', '/orgs/:orgId/audits/:bookingId/publish', false],
      ['GET', '/audit/:orgId/:bookingId', false],
      ['POST', '/calendar/oauth/finish', false],
      ['POST', '/notices/slack/finish', false],
      ['POST', '/notices/discord/finish', false],
      ['POST', '/orgs/:orgId/bookings/:bookingId/audio', false],
      ['POST', '/orgs/:orgId/recordings', false],
      ['POST', '/orgs/:orgId/bookings/:bookingId/record-by', false],
      ['POST', '/orgs/:orgId/bookings/:bookingId/move-recording', false],
      ['POST', '/orgs/:orgId/recordings/:recordingId/name', false],
      ['POST', '/orgs/:orgId/recordings/:recordingId/check', false],
    ]);

    const raw = new Request('http://localhost/api/auth/get-session');
    const context = (param: Record<string, string> = {}) => ({ req: { raw, param: (k: string) => param[k] } });
    const handlerOf = (route: (typeof routes)[number]) => {
      if (!('handler' in route) || !route.handler) throw new Error(`${route.path} has no handler`);
      return route.handler;
    };
    await handlerOf(routes[0]!)(context() as never, (async () => {}) as never);
    await handlerOf(routes[5]!)(context({ orgId: 'o1', itemId: 's1' }) as never, (async () => {}) as never);
    await handlerOf(routes[6]!)(context({ orgId: 'o1' }) as never, (async () => {}) as never);
    await handlerOf(routes[10]!)(context({ orgId: 'o1', calendarId: 'c1' }) as never, (async () => {}) as never);
    for (const i of [11, 12, 13]) await handlerOf(routes[i]!)(context({ orgId: 'o1', calendarId: 'c1', eventId: 'e1' }) as never, (async () => {}) as never);
    await handlerOf(routes[14]!)(context() as never, (async () => {}) as never);
    await handlerOf(routes[15]!)(context() as never, (async () => {}) as never);
    for (const i of [17, 18, 19]) await handlerOf(routes[i]!)(context({ orgId: 'o1' }) as never, (async () => {}) as never);
    for (const i of [20, 21, 22, 23, 24, 25, 26]) await handlerOf(routes[i]!)(context({ orgId: 'o1', callId: 'k1' }) as never, (async () => {}) as never);
    for (const i of [27, 28, 29, 30, 31, 32, 33, 34]) await handlerOf(routes[i]!)(context({ orgId: 'o1', bookingId: 'b1' }) as never, (async () => {}) as never);
    await handlerOf(routes[35]!)(context({ orgId: 'o1', bookingId: 'b1' }) as never, (async () => {}) as never);
    await handlerOf(routes[36]!)(context({ orgId: 'o1', bookingId: 'b1' }) as never, (async () => {}) as never);
    await handlerOf(routes[37]!)(context({ orgId: 'o1', bookingId: 'b1' }) as never, (async () => {}) as never);
    await handlerOf(routes[38]!)(context({ orgId: 'o1', bookingId: 'b1' }) as never, (async () => {}) as never);
    await handlerOf(routes[39]!)(context({ orgId: 'o1', bookingId: 'b1' }) as never, (async () => {}) as never);
    await handlerOf(routes[40]!)(context({ orgId: 'o1', bookingId: 'b1' }) as never, (async () => {}) as never);
    await handlerOf(routes[41]!)(context({ orgId: 'o1' }) as never, (async () => {}) as never);
    await handlerOf(routes[42]!)(context({ orgId: 'o1', practiceId: 'p1' }) as never, (async () => {}) as never);
    await handlerOf(routes[43]!)(context({ orgId: 'o1', practiceId: 'p1' }) as never, (async () => {}) as never);
    await handlerOf(routes[46]!)(context({ orgId: 'o1' }) as never, (async () => {}) as never);
    await handlerOf(routes[47]!)(context({ orgId: 'o1' }) as never, (async () => {}) as never);
    for (const i of [48, 49]) await handlerOf(routes[i]!)(context({ orgId: 'o1', platform: 'slack' }) as never, (async () => {}) as never);
    await handlerOf(routes[50]!)(context({ orgId: 'o1' }) as never, (async () => {}) as never);
    await handlerOf(routes[55]!)(context({ orgId: 'o1' }) as never, (async () => {}) as never);
    for (const i of [58, 59, 60, 61, 62, 63, 64, 65, 69, 70, 71]) await handlerOf(routes[i]!)(context({ orgId: 'o1', bookingId: 'b1' }) as never, (async () => {}) as never);
    await handlerOf(routes[72]!)(context({ orgId: 'o1', bookingId: 'b1' }) as never, (async () => {}) as never);
    await handlerOf(routes[73]!)(context({ orgId: 'o1', recordingId: 'r1' }) as never, (async () => {}) as never);
    const orgCalls = metered.length;
    for (const i of [44, 45, 51, 52, 53, 54, 56, 66, 67, 68]) await handlerOf(routes[i]!)(context() as never, (async () => {}) as never);
    // Each company route runs inside that company's model meter; the others run unmetered.
    expect(metered.length).toBe(orgCalls);
    expect(new Set(metered)).toEqual(new Set(['o1']));
    expect(seen).toEqual([
      'auth http://localhost/api/auth/get-session',
      'library o1 services s1',
      'company o1 -',
      'calendars o1 c1 events',
      'calendars o1 c1 skip e1',
      'calendars o1 c1 skip e1',
      'calendars o1 c1 sales e1',
      'calendar callback',
      'recall webhook',
      'company o1 approve',
      'company o1 look',
      'company o1 read-look',
      'transcript o1 k1',
      'call o1 k1 view',
      'call o1 k1 stream',
      'call o1 k1 math',
      'call o1 k1 better',
      'screen o1 k1 false',
      'screen o1 k1 true',
      'follow-up o1 b1 -',
      'follow-up o1 b1 draft',
      'follow-up o1 b1 publish',
      'follow-up o1 b1 email',
      'follow-up o1 b1 paid',
      'follow-up o1 b1 unpaid',
      'follow-up page o1 b1 false',
      'follow-up page o1 b1 true',
      'rerun report o1 b1',
      'typed notes o1 b1',
      'add bot o1 b1',
      'practice o1 b1',
      'call review o1 b1',
      'recording GET o1 b1',
      'practice industry o1',
      'practice audio GET o1 p1',
      'practice review o1 p1',
      'notices o1',
      'notice channels o1 - -',
      'notice channels o1 slack -',
      'notice channels o1 slack connect',
      'usage o1',
      'remove calls o1',
      'company o1 audit-fee',
      'company o1 keeps',
      'company o1 past-work',
      'company o1 opening',
      'audit o1 b1 -',
      'audit o1 b1 make',
      'audit o1 b1 publish',
      'audit page o1 b1',
      'call audio o1 b1',
      'start recording o1',
      'record by o1 b1',
      'move o1 b1',
      'name recording o1 r1',
      'practice begin',
      'practice finish',
      'slack callback',
      'discord callback',
      'notice webhook teams',
      'notice webhook telegram',
      'company research',
      'calendar finish',
      'slack finish',
      'discord finish',
    ]);
  });
});
