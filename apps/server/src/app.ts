import { type Auth, signedInUser } from '@prepwon/auth';
import type { ControlDb } from '@prepwon/db';
import { createHash } from 'node:crypto';

import { Mastra } from '@mastra/core';
import { registerApiRoute } from '@mastra/core/server';
import { InMemoryStore, type MastraCompositeStore } from '@mastra/core/storage';
import { researchAgents, researchClassifiers, researchWorkflows } from '@prepwon/research';
import { PLAYBOOK_TEMPLATES, SERVICE_TEMPLATES } from '@prepwon/domain';
import { z } from 'zod';

import { orgLibrary, playbookInput, playbookPatch, serviceInput, servicePatch } from './library.ts';

import { checklistAgent } from './report/checklist.ts';
import { problemsAgent } from './report/problems.ts';
import { createReportResearchWorkflow } from './report/research.ts';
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
  /** The org's playbooks, services and the shared library, for signed-in members. */
  library(request: Request, orgId: string, kind: LibraryKind, itemId?: string): Promise<Response>;
}

export type LibraryKind = 'templates' | 'playbooks' | 'services';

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
  /** The scheduling tool's own id for the booking, when it sends one. */
  bookingId: z.string().trim().min(1).max(200).optional(),
});

/**
 * One key per booking, so a delivery the scheduling tool repeats is not a
 * second booking: its own booking id when it sends one, otherwise who booked,
 * which meeting and when.
 */
export function bookingKey(booking: BookingInput): string {
  if (booking.bookingId) return `id:${booking.bookingId}`;
  const parts = [booking.prospectEmail.toLowerCase(), booking.meetingUrl, new Date(booking.startAt).toISOString()];
  return `sha256:${createHash('sha256').update(parts.join('\n')).digest('hex')}`;
}

export type BookingInput = z.infer<typeof bookingInput>;

const json = (body: unknown, status = 200) => Response.json(body, { status });

/** Parses a JSON body against a schema, or answers 400. */
async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<{ data: T } | { error: Response }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { error: json({ error: 'invalid', message: 'The body is not JSON' }, 400) };
  }
  const parsed = schema.safeParse(body);
  if (parsed.success) return { data: parsed.data };
  const issue = parsed.error.issues[0];
  return { error: json({ error: 'invalid', message: issue ? `${issue.path.join('.') || 'body'}: ${issue.message}` : 'Invalid body' }, 400) };
}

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
      const key = bookingKey(booking);
      const db = await control.openOrgDb(orgId);
      // A repeated delivery finds the key taken and gets the first booking's id; nothing starts again.
      const inserted = await db.execute({
        sql: `INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, meeting_url, starts_at, booking_key)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT (booking_key) WHERE booking_key IS NOT NULL DO NOTHING RETURNING id`,
        args: [
          crypto.randomUUID(),
          new Date().toISOString(),
          JSON.stringify(booking),
          booking.prospectEmail.toLowerCase(),
          booking.website,
          booking.meetingUrl,
          new Date(booking.startAt).toISOString(),
          key,
        ],
      });
      if (!inserted.rows[0]) {
        const { rows } = await db.execute({ sql: 'SELECT id FROM bookings WHERE booking_key = ?', args: [key] });
        return json({ id: String(rows[0]!.id), repeated: true }, 200);
      }
      const id = String(inserted.rows[0].id);
      onBooking?.(orgId, id).catch((error: unknown) => {
        console.error(`[BOOKING] workflow failed for ${id}: ${error instanceof Error ? error.message : String(error)}`);
      });
      return json({ id }, 201);
    },

    async library(request, orgId, kind, itemId) {
      const user = await signedInUser(auth, request.headers);
      if (!user) return json({ error: 'unauthorized' }, 401);
      // Members read; only owners change what the org sells and at what price. Another org's data answers 404.
      const role = (await control.orgsForUser(user.id)).find((o) => o.id === orgId)?.role;
      if (!role) return json({ error: 'not_found' }, 404);
      const method = request.method.toUpperCase();
      if (method !== 'GET' && role !== 'owner') return json({ error: 'forbidden', message: 'Only an owner can change this' }, 403);

      if (kind === 'templates') {
        return method === 'GET' ? json({ playbooks: PLAYBOOK_TEMPLATES, services: SERVICE_TEMPLATES }) : json({ error: 'method_not_allowed' }, 405);
      }
      const lib = orgLibrary(await control.openOrgDb(orgId));
      const missing = () => json({ error: 'not_found' }, 404);

      if (kind === 'playbooks') {
        if (!itemId && method === 'GET') return json({ playbooks: await lib.playbooks() });
        if (!itemId && method === 'POST') {
          const b = await readBody(request, playbookInput);
          return 'error' in b ? b.error : json(await lib.addPlaybook(b.data), 201);
        }
        if (itemId && method === 'PATCH') {
          const b = await readBody(request, playbookPatch);
          if ('error' in b) return b.error;
          return (await lib.updatePlaybook(itemId, b.data).then((p) => p && json(p))) ?? missing();
        }
        if (itemId && method === 'DELETE') return (await lib.removePlaybook(itemId)) ? new Response(null, { status: 204 }) : missing();
      } else {
        if (!itemId && method === 'GET') return json({ services: await lib.services() });
        if (!itemId && method === 'POST') {
          const b = await readBody(request, serviceInput);
          return 'error' in b ? b.error : json(await lib.addService(b.data), 201);
        }
        if (itemId && method === 'PATCH') {
          const b = await readBody(request, servicePatch);
          if ('error' in b) return b.error;
          return (await lib.updateService(itemId, b.data).then((x) => x && json(x))) ?? missing();
        }
        if (itemId && method === 'DELETE') return (await lib.removeService(itemId)) ? new Response(null, { status: 204 }) : missing();
      }
      return json({ error: 'method_not_allowed' }, 405);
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
    registerApiRoute('/orgs/:orgId/library', {
      method: 'GET',
      ...open,
      handler: (c) => handlers.library(c.req.raw, c.req.param('orgId'), 'templates'),
    }),
    ...(['playbooks', 'services'] as const).flatMap((kind) => [
      registerApiRoute(`/orgs/:orgId/${kind}`, {
        method: 'ALL',
        ...open,
        handler: (c) => handlers.library(c.req.raw, c.req.param('orgId'), kind),
      }),
      registerApiRoute(`/orgs/:orgId/${kind}/:itemId`, {
        method: 'ALL',
        ...open,
        handler: (c) => handlers.library(c.req.raw, c.req.param('orgId'), kind, c.req.param('itemId')),
      }),
    ]),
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
  /** The report research workflow. Default: the fixed steps on the Firecrawl API. */
  reportResearchWorkflow?: ReturnType<typeof createReportResearchWorkflow>;
}

/**
 * The server's Mastra instance: the routes, the research engine's agents,
 * workflow and classifier, the report research with its checklist agent, and
 * the booking workflow with its problems agent.
 */
export function createMastra(handlers: Handlers, options: MastraOptions = {}): Mastra {
  return new Mastra({
    storage: options.storage ?? new InMemoryStore(),
    agents: { ...researchAgents, reportProblems: problemsAgent, reportChecklist: checklistAgent },
    workflows: {
      ...researchWorkflows,
      reportResearch: options.reportResearchWorkflow ?? createReportResearchWorkflow(),
      ...(options.bookingWorkflow && { booking: options.bookingWorkflow }),
    },
    classifiers: researchClassifiers,
    server: { port: options.port, host: options.host, apiPrefix: MASTRA_API_PREFIX, apiRoutes: apiRoutes(handlers) },
  });
}
