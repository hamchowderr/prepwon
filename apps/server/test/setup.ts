/** Pins every model call to this run's AIMock and stubs the provider keys, so no test reaches a real service. */
import { inject } from 'vitest';

process.env.USE_AIMOCK = 'true';
process.env.AIMOCK_URL = inject('aimockUrl');
process.env.AI_GATEWAY_API_KEY = 'stub';
process.env.FIRECRAWL_API_KEY = 'stub';
process.env.MASTRA_TELEMETRY_DISABLED = '1';
process.env.EVIDENCE_CHECK = '0';
delete process.env.RECALL_API_KEY;
delete process.env.AIMOCK_MODEL;
