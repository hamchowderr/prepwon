import { createMastra } from '../app.ts';
import { mailerFromEnv } from '@prepwon/auth';
import { configFromEnv, openServer } from '../server.ts';

/**
 * Prepwon's server. Routes:
 * - GET  /health                  Mastra's liveness check
 * - ALL  /api/auth/*              Better Auth: email code sign-in and sessions
 * - POST /orgs/:orgId/bookings    a scheduling tool's booking webhook (per-organisation secret)
 * - /mastra/*                     Mastra's own API
 */
const { handlers } = await openServer(configFromEnv(), mailerFromEnv(process.env));

export const mastra = createMastra(handlers, {
  port: Number(process.env.PORT ?? 4111),
  host: process.env.HOST ?? '0.0.0.0',
});
