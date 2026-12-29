import { mailerFromEnv } from '@prepwon/auth';

import { createMastra } from '../app.ts';
import { crmFromEnv } from '../crm.ts';
import { calendarAppsFromEnv, calendarAuth } from '../calendar/oauth.ts';
import { bookingBot } from '../bookings/bot.ts';
import { bookingChanges } from '../bookings/changes.ts';
import { bookingRecordBy } from '../bookings/record-by.ts';
import { calendarService } from '../calendar/service.ts';
import { firecrawlBrandReader, readSiteLook } from '../company/look.ts';
import { draftProfile, firecrawlReader } from '../company/profile.ts';
import { payLinksFromEnv } from '../followup/pay.ts';
import { practiceAudioFromEnv } from '../practice/audio.ts';
import { practiceFromEnv } from '../practice/handlers.ts';
import { pageFilesFromEnv } from '../followup/store.ts';
import { libraryFinder } from '../library.ts';
import { agentExtractor } from '../live/extract.ts';
import { liveCalls } from '../live/service.ts';
import { createBookingWorkflow, runBooking } from '../report/workflow.ts';
import { afterCallEvents } from '../aftercall/events.ts';
import { createAfterCallWorkflow, runAfterCall } from '../aftercall/workflow.ts';
import { dueResults } from '../followup/results.ts';
import { endingTrials } from '../followup/trials.ts';
import { createDailyWorkflow } from '../notices/daily.ts';
import { nextOffers } from '../notices/next-offer.ts';
import { quietDeals } from '../notices/quiet.ts';
import { unpaidDeals } from '../notices/unpaid.ts';
import { appNotifier } from '../notices/store.ts';
import { noticeChannels, noticeChannelsConfigFromEnv } from '../notices/channels.ts';
import { MastraStateAdapter } from '@mastra/core/channels';
import { followUpAgent } from '../followup/draft.ts';
import { followUpEmailAgent } from '../followup/email.ts';
import { type LaterDeps, laterEmailAgent } from '../followup/later.ts';
import { callNotesAgent } from '../aftercall/notes.ts';
import { callReviewAgent } from '../aftercall/review.ts';
import { configFromEnv, openMastraStore, openServer, recallFromEnv } from '../server.ts';
import { type UsageMeter, usageLimitsFromEnv, usageMeter } from '../usage/caps.ts';
import { transcribeAudio, withModelMeter } from '@prepwon/models';

/**
 * Prepwon's server. Routes:
 * - GET  /health                  Mastra's liveness check
 * - POST /orgs/:orgId/bookings/:bookingId/bot    a rep adds a bot to a call that has none
 * - ALL  /api/auth/*              Better Auth: email code sign-in and sessions
 * - /orgs/:orgId/library, playbooks, services   the org's playbooks and prices (members read, owners change)
 * - /orgs/:orgId/company[/draft|/approve]       what the org sells, drafted from its website, used once approved
 * - /orgs/:orgId/calendars[/connect|/:id|/:id/events]  each rep's own calendar (Recall Calendar V2)
 * - GET  /calendar/oauth/callback  the calendar sign-in's answer, passed on to the web app
 * - POST /calendar/oauth/finish    connects it, for the person who started the sign-in
 * - POST /recall/calendar          Recall's calendar.* webhooks, and recording.done / transcript.done /
 *                                 transcript.failed for notes after the call (RECALL_WEBHOOK_SECRET)
 * - GET  /notices/slack|discord/callback  a chat app's sign-in answer, passed on to the web app
 * - POST /notices/slack|discord/finish    links it, for the person who started the sign-in
 * - GET  /orgs/:orgId/notices      the signed-in member's notices
 * - /orgs/:orgId/bookings/:bookingId/practice   whether a practice call can start (GET); starts one, with a room token for the rep's browser (POST)
 * - POST /orgs/:orgId/bookings/:bookingId/audio   turns an audio file of a call recorded elsewhere into a transcript, keeping neither
 * - POST /orgs/:orgId/bookings/:bookingId/call-review   runs a real call's failed review again
 * - /orgs/:orgId/practice   whether practice is on (GET); starts a call with an owner made up from an industry, no booking needed (POST)
 * - POST /orgs/:orgId/practice/:practiceId/review   runs a practice call's failed review again
 * - POST /practice/voice/begin, /practice/voice/finish   the voice worker (apps/voice) asks who to play, and sends the finished call for its review
 * - GET  /orgs/:orgId/usage        this month's use of the platform's keys against the company's caps
 * - POST /orgs/:orgId/recordings   lets a rep's desktop app record a call: a token for that one recording
 * - POST /orgs/:orgId/recordings/:id/name   says who a recording with no booking was with
 * - POST /orgs/:orgId/recordings/:id/check  says whether a computer recording is saved, and its notes ready
 * - POST /orgs/:orgId/calls/:callId/transcript   a bot's or computer recording's realtime webhook (per-call secret in the URL)
 * - GET  /orgs/:orgId/calls/:callId/live[/stream], POST .../math   the rep's live view and the screen switch
 * - GET  /orgs/:orgId/calls/:callId/screen[/stream]   the prospect's screen (signed link)
 * - /orgs/:orgId/follow-ups/:bookingId[/draft|/publish]   a booking's follow-up page (members read and write)
 * - GET  /follow-up/:orgId/:bookingId, POST .../accept   the prospect's follow-up page (signed link)
 * - /orgs/:orgId/audits/:bookingId[/make|/publish]   a booking's lead leak audit (members read and write)
 * - GET  /audit/:orgId/:bookingId   the audit as the owner gets it (signed link)
 * - /orgs/:orgId/company/audit-fee   what the company charges for an audit (owners write)
 * - /orgs/:orgId/company/keeps   what clients keep, in the company's own words (owners write)
 * - /orgs/:orgId/company/past-work   the company's own finished work (owners write)
 * - /orgs/:orgId/company/opening   what a rep says first on a call, in the company's own words (owners write)
 * - /mastra/*                     Mastra's own API
 */
const config = configFromEnv();
const { storage, memoryStore } = await openMastraStore(config.mastraUrl, process.env.PREPWON_MASTRA_DB_TOKEN);
// Slack (SLACK_CLIENT_ID/SECRET, SLACK_SIGNING_SECRET, SLACK_ENCRYPTION_KEY), Teams (TEAMS_APP_ID/PASSWORD,
// TEAMS_APP_INSTALL_URL, TEAMS_APP_TENANT_ID), Telegram (TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET_TOKEN,
// TELEGRAM_BOT_USERNAME) and Discord (DISCORD_CLIENT_ID/SECRET, DISCORD_BOT_TOKEN): each one whose variables are all set gets copies of rep notices.
const appUrl = process.env.PREPWON_APP_URL || config.publicUrl;
let channels: ReturnType<typeof noticeChannels> | null = null;
// Read at send time: the channels are made with the control database, after this line.
const notifierFor = (control: Parameters<typeof appNotifier>[0]) => appNotifier(control, { send: (orgId, notice) => channels?.send(orgId, notice) ?? Promise.resolve() });
const recall = recallFromEnv(process.env);
const calendarLogin = calendarAuth(calendarAppsFromEnv(process.env), config.publicUrl);
const logged = (what: string) => (error: unknown) => console.error(`[BOOKING] ${what}: ${error instanceof Error ? error.message : String(error)}`);
const onBooking = (orgId: string, bookingId: string) => runBooking(mastra, control, orgId, bookingId);
// Moves or removes a booking's own bot when the calendar moves or cancels it, or a rep removes it.
const onBookingChange = (orgId: string, bookingId: string, change: 'moved' | 'cancelled') =>
  bookingChanges({ control, recall, publicUrl: config.publicUrl, usage })(orgId, bookingId, change);
// Monthly caps per company on the platform's keys: PREPWON_LIMIT_BOT_MINUTES, PREPWON_LIMIT_RESEARCH_RUNS,
// PREPWON_LIMIT_MODEL_TOKENS, PREPWON_LIMIT_PRACTICE_MINUTES (unset: no cap); a company's own caps in the control table org_limits.
let usage!: UsageMeter;
const meterFor = (orgId: string) => usage.model(orgId);
// Notes, a follow-up draft and a CRM note, from a recording or from what the rep typed.
const startAfterCall = (orgId: string, callId: string): Promise<unknown> =>
  withModelMeter(meterFor(orgId), () => runAfterCall(mastra, control, notifierFor(control), orgId, callId));
const { control, handlers }: Awaited<ReturnType<typeof openServer>> = await openServer(config, mailerFromEnv(process.env), {
  usage: (control) => (usage = usageMeter({ control, defaults: usageLimitsFromEnv(process.env), notify: notifierFor(control) })),
  onBooking,
  onBookingChange,
  readLook: (website) => readSiteLook(firecrawlBrandReader(), website),
  addBot: (orgId, bookingId) => bookingBot({ control, recall, publicUrl: config.publicUrl, usage }).retry(orgId, bookingId),
  recordBy: (orgId, bookingId, by, calendars) => bookingRecordBy({ control, recall, publicUrl: config.publicUrl, usage, calendars })(orgId, bookingId, by),
  draftCompany: (website) => draftProfile(mastra.getAgent('companyProfile'), firecrawlReader(), website),
  // Calendars need Recall and at least one sign-in app (GOOGLE_CALENDAR_CLIENT_ID/SECRET, MICROSOFT_CALENDAR_CLIENT_ID/SECRET).
  calendars: recall && calendarLogin.platforms.length ? (control) =>
          calendarService({
            control,
            recall,
            auth: calendarLogin,
            publicUrl: config.publicUrl,
            notify: notifierFor(control),
            usage,
            // Sales calls become bookings with reports.
            bookings: {
              created: (orgId, id) => void onBooking(orgId, id).catch(logged(`workflow failed for ${id}`)),
              changed: (orgId, id, change) => void onBookingChange(orgId, id, change).catch(logged(`${change} handling failed for ${id}`)),
            },
          }) : undefined,
  recallWebhookSecret: process.env.RECALL_WEBHOOK_SECRET,
  appUrl,
  // R2_BUCKET, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY; else a folder beside the org databases.
  followUpFiles: pageFilesFromEnv(process.env, config.dataDir),
  // COMPOSIO_API_KEY and COMPOSIO_AUTH_CONFIG_STRIPE: pay links in the org's own Stripe.
  payLinks: payLinksFromEnv(process.env),
  // The prospect's first open and their accept, in the app and the rep's chat apps.
  notify: notifierFor,
  // A finished recording becomes a transcript, then notes, a follow-up draft and a CRM note.
  afterCall: recall
    ? (control) =>
        afterCallEvents({
          control,
          recall,
          notify: notifierFor(control),
          usage,
          start: startAfterCall,
          crmFor: crmFromEnv(process.env, control, config.authSecret),
        })
    : undefined,
  startAfterCall,
  recordings: recall,
  desktop: recall,
  transcribe: transcribeAudio,
  // LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET: practice calls, once the voice worker runs.
  practice: practiceFromEnv(process.env),
  // PRACTICE_AUDIO_R2_*: their sound, recorded by LiveKit into Cloudflare R2.
  practiceAudio: practiceAudioFromEnv(process.env, practiceFromEnv(process.env)),
  noticeChannels: (control) =>
    (channels = noticeChannels({
      control,
      config: noticeChannelsConfigFromEnv(process.env),
      state: new MastraStateAdapter(memoryStore!),
      publicUrl: config.publicUrl,
      appUrl,
    })),
  live: (control) => liveCalls({ control, extract: (s, to) => agentExtractor(mastra.getAgent('liveCall'))(s, to), findPlaybook: libraryFinder((orgId) => control.openOrgDb(orgId)) }),
});

// Emails drafted by the daily check, for reps to send themselves.
const later: LaterDeps = {
  control,
  files: pageFilesFromEnv(process.env, config.dataDir),
  emailAgent: laterEmailAgent,
  secret: config.authSecret,
  appUrl,
  metered: (orgId, fn) => withModelMeter(meterFor(orgId), fn),
};

export const mastra = createMastra(handlers, {
  meterFor,
  port: Number(process.env.PORT ?? 4111),
  host: process.env.HOST ?? '0.0.0.0',
  storage,
  bookingWorkflow: createBookingWorkflow({
    control,
    recall,
    publicUrl: config.publicUrl,
    findPlaybook: libraryFinder((orgId) => control.openOrgDb(orgId)),
    usage,
    // FluentCRM on the company's own site, or COMPOSIO_API_KEY with COMPOSIO_AUTH_CONFIG_HUBSPOT / _GOHIGHLEVEL / _SALESFORCE; tool versions pinned by COMPOSIO_TOOLKIT_VERSION_*.
    crmFor: crmFromEnv(process.env, control, config.authSecret),
  }),
  dailyWorkflow: createDailyWorkflow({ control, notify: notifierFor(control), checks: [endingTrials, quietDeals(later), nextOffers(later), dueResults, unpaidDeals({ files: later.files, payLinks: payLinksFromEnv(process.env) })] }),
  afterCallWorkflow: createAfterCallWorkflow({
    control,
    recall: recall ?? undefined,
    notesWriter: callNotesAgent,
    callReader: callReviewAgent,
    notify: notifierFor(control),
    followUpFiles: pageFilesFromEnv(process.env, config.dataDir),
    followUpWriter: followUpAgent,
    followUpEmail: { emailAgent: followUpEmailAgent, secret: config.authSecret, appUrl },
    crmFor: crmFromEnv(process.env, control, config.authSecret),
  }),
});
