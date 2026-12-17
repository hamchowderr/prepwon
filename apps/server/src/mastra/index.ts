import { LibSQLStore } from '@mastra/libsql';
import { mailerFromEnv } from '@prepwon/auth';

import { createMastra } from '../app.ts';
import { draftProfile, firecrawlReader } from '../company/profile.ts';
import { libraryFinder } from '../library.ts';
import { createBookingWorkflow, runBooking } from '../report/workflow.ts';
import { configFromEnv, openServer, recallFromEnv } from '../server.ts';

/**
 * Prepwon's server. Routes:
 * - GET  /health                  Mastra's liveness check
 * - ALL  /api/auth/*              Better Auth: email code sign-in and sessions
 * - POST /orgs/:orgId/bookings    a scheduling tool's booking webhook (per-organisation secret);
 *                                 starts the booking workflow (research, report, meeting bot)
 * - /orgs/:orgId/library, playbooks, services   the org's playbooks and prices (members read, owners change)
 * - /orgs/:orgId/company[/draft|/approve]       what the org sells, drafted from its website, used once approved
 * - /mastra/*                     Mastra's own API
 */
const config = configFromEnv();
const { control, handlers }: Awaited<ReturnType<typeof openServer>> = await openServer(config, mailerFromEnv(process.env), {
  onBooking: (orgId, bookingId) => runBooking(mastra, control, orgId, bookingId),
  draftCompany: (website) => draftProfile(mastra.getAgent('companyProfile'), firecrawlReader(), website),
});

export const mastra = createMastra(handlers, {
  port: Number(process.env.PORT ?? 4111),
  host: process.env.HOST ?? '0.0.0.0',
  storage: new LibSQLStore({ id: 'prepwon-mastra', url: config.mastraUrl, authToken: process.env.PREPWON_MASTRA_DB_TOKEN }),
  bookingWorkflow: createBookingWorkflow({
    control,
    recall: recallFromEnv(process.env),
    publicUrl: config.publicUrl,
    findPlaybook: libraryFinder((orgId) => control.openOrgDb(orgId)),
  }),
});
