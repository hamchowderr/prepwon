/**
 * `npm run funnel-numbers -w @prepwon/research -- hvac`: prints one industry's
 * funnel figures and candidates for better ones. Needs `FIRECRAWL_API_KEY`.
 */
import { webSearch } from './fixed/web-search.ts';
import { funnelResearch } from './funnel-research.ts';

console.log(await funnelResearch(process.argv[2] ?? '', webSearch, new Date().getFullYear()));
