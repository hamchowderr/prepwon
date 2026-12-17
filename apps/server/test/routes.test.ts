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
      bookings: async (_req, orgId) => {
        seen.push(`bookings ${orgId}`);
        return new Response(null, { status: 201 });
      },
      library: async (_req, orgId, kind, itemId) => {
        seen.push(`library ${orgId} ${kind} ${itemId ?? '-'}`);
        return new Response(null, { status: 200 });
      },
      company: async (_req, orgId, action) => {
        seen.push(`company ${orgId} ${action ?? '-'}`);
        return new Response(null, { status: 200 });
      },
    };
    const routes = apiRoutes(handlers);
    expect(routes.map((r) => [r.method, r.path, r.requiresAuth])).toEqual([
      ['ALL', '/api/auth/*', false],
      ['POST', '/orgs/:orgId/bookings', false],
      ['GET', '/orgs/:orgId/library', false],
      ['ALL', '/orgs/:orgId/playbooks', false],
      ['ALL', '/orgs/:orgId/playbooks/:itemId', false],
      ['ALL', '/orgs/:orgId/services', false],
      ['ALL', '/orgs/:orgId/services/:itemId', false],
      ['ALL', '/orgs/:orgId/company', false],
      ['POST', '/orgs/:orgId/company/draft', false],
      ['POST', '/orgs/:orgId/company/approve', false],
    ]);

    const raw = new Request('http://localhost/api/auth/get-session');
    const context = (param: Record<string, string> = {}) => ({ req: { raw, param: (k: string) => param[k] } });
    const handlerOf = (route: (typeof routes)[number]) => {
      if (!('handler' in route) || !route.handler) throw new Error(`${route.path} has no handler`);
      return route.handler;
    };
    await handlerOf(routes[0]!)(context() as never, (async () => {}) as never);
    await handlerOf(routes[1]!)(context({ orgId: 'o1' }) as never, (async () => {}) as never);
    await handlerOf(routes[6]!)(context({ orgId: 'o1', itemId: 's1' }) as never, (async () => {}) as never);
    await handlerOf(routes[7]!)(context({ orgId: 'o1' }) as never, (async () => {}) as never);
    await handlerOf(routes[9]!)(context({ orgId: 'o1' }) as never, (async () => {}) as never);
    expect(seen).toEqual(['auth http://localhost/api/auth/get-session', 'bookings o1', 'library o1 services s1', 'company o1 -', 'company o1 approve']);
  });
});
