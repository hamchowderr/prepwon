import type { Auth } from '@prepwon/auth';
import type { ControlDb } from '@prepwon/db';
import { Mastra } from '@mastra/core';
import { registerApiRoute } from '@mastra/core/server';
import { InMemoryStore, type MastraCompositeStore } from '@mastra/core/storage';
import { researchAgents, researchClassifiers, researchWorkflows } from '@prepwon/research';
import { z } from 'zod';

import { problemsAgent } from './report/problems.ts';
import type { createBookingWorkflow } from './report/workflow.ts';

export interface ServerDeps {
  control: ControlDb;
  auth: Auth;
  /**
   * Called once a booking is stored, without waiting: starts the booking
   * workflow. The webhook answers 201 whatever this does.
   */
  onBooking?: (orgId: string, bookingId: string) => Promise<unknown>;
}

export interface Handlers {
  /** Better Auth's handler for everything under /api/auth. */
  auth(request: Request): Promise<Response>;
  bookings(request: Request, orgId: string): Promise<Response>;
}

/** The header the booking webhook carries its secret in. */
export const BOOKINGS_SECRET_HEADER = 'x-hook-secret';
export const MAX_BOOKING_BYTES = 64 * 1024;

/** A booking from a scheduling tool. Fields beyond these are kept in the payload. */
export const bookingInput = z.looseObject({
  prospectEmail: z.email(),
  prospectName: z.string().trim().min(1).max(200),
  website: z.url({ protocol: /^https?$/, hostname: z.regexes.domain }),
  meetingUrl: z.url(),
  startAt: z.iso.datetime({ offset: true }),
});

export type BookingInput = z.infer<typeof bookingInput>;

const json = (body: unknown, status = 200) => Response.json(body, { status });

export function createHandlers({ control, auth, onBooking }: ServerDeps): Handlers {
  return {
    auth: (request) => auth.handler(request),

    async bookings(request, orgId) {
      if (!(await control.getOrg(orgId))) return json({ error: 'not_found', message: 'No such organisation' }, 404);
      const given = request.headers.get(BOOKINGS_SECRET_HEADER) ?? '';
      if (!(await control.checkBookingsSecret(orgId, given))) return json({ error: 'unauthorized' }, 401);

      const text = await request.text();
      if (Buffer.byteLength(text) > MAX_BOOKING_BYTES) return json({ error: 'too_large' }, 413);
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        return json({ error: 'invalid', message: 'The body is not JSON' }, 400);
      }
      const parsed = bookingInput.safeParse(body);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        return json({ error: 'invalid', message: issue ? `${issue.path.join('.')}: ${issue.message}` : 'Invalid booking' }, 400);
      }

      const booking = parsed.data;
      const id = crypto.randomUUID();
      const db = await control.openOrgDb(orgId);
      await db.execute({
        sql: `INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, meeting_url, starts_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          new Date().toISOString(),
          JSON.stringify(booking),
          booking.prospectEmail.toLowerCase(),
          booking.website,
          booking.meetingUrl,
          new Date(booking.startAt).toISOString(),
        ],
      });
      onBooking?.(orgId, id).catch((error: unknown) => {
        console.error(`[BOOKING] workflow failed for ${id}: ${error instanceof Error ? error.message : String(error)}`);
      });
      return json({ id }, 201);
    },
  };
}

const open = { requiresAuth: false } as const;

/**
 * The handlers as Mastra routes. Each route checks its own credential.
 * GET /health is Mastra's own: it answers 200 `{ "success": true }` and a
 * custom route on the same path never runs.
 */
export function apiRoutes(handlers: Handlers) {
  return [
    registerApiRoute('/api/auth/*', { method: 'ALL', ...open, handler: (c) => handlers.auth(c.req.raw) }),
    registerApiRoute('/orgs/:orgId/bookings', {
      method: 'POST',
      ...open,
      handler: (c) => handlers.bookings(c.req.raw, c.req.param('orgId')),
    }),
  ];
}

/** Mastra's own routes move to /mastra, because it reserves its prefix and Better Auth keeps its default /api/auth. */
export const MASTRA_API_PREFIX = '/mastra';

export interface MastraOptions {
  port?: number;
  host?: string;
  /** Workflow snapshots, so runs a restart cut short are restarted on boot. Default: in memory. */
  storage?: MastraCompositeStore;
  /** The booking workflow; without it, bookings are stored and nothing more. */
  bookingWorkflow?: ReturnType<typeof createBookingWorkflow>;
}

/**
 * The server's Mastra instance: the routes, the research engine's agents,
 * workflow and classifier, and the booking workflow with its problems agent.
 */
export function createMastra(handlers: Handlers, options: MastraOptions = {}): Mastra {
  return new Mastra({
    storage: options.storage ?? new InMemoryStore(),
    agents: { ...researchAgents, reportProblems: problemsAgent },
    workflows: { ...researchWorkflows, ...(options.bookingWorkflow && { booking: options.bookingWorkflow }) },
    classifiers: researchClassifiers,
    server: { port: options.port, host: options.host, apiPrefix: MASTRA_API_PREFIX, apiRoutes: apiRoutes(handlers) },
  });
}
