/**
 * Loaded before every test file. Pins the environment so no test can reach a
 * real model or Firecrawl: model calls go to the AIMock this run started
 * (`test/global-setup.ts`), the provider keys are stubs the real services
 * would reject, and the evidence check is off unless a test turns it on.
 */
import { inject } from 'vitest';

process.env.USE_AIMOCK = 'true';
process.env.AIMOCK_URL = inject('aimockUrl');
process.env.AI_GATEWAY_API_KEY = 'stub';
process.env.FIRECRAWL_API_KEY = 'stub';
// No pacing: a test that counts calls sets its own limit (test/tools/firecrawl-pace.test.ts).
process.env.FIRECRAWL_RATE_PER_MIN = '0';
process.env.MASTRA_TELEMETRY_DISABLED = '1';
process.env.EVIDENCE_CHECK = '0';
delete process.env.FIRECRAWL_API_URL;
delete process.env.AIMOCK_MODEL;
