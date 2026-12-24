/**
 * Tier 3 of the retrieval capability: a page that has to be driven.
 *
 * Some facts are behind an interaction rather than behind a url — a pricing
 * table that only renders after a plan toggle, a directory that paginates with
 * a button, a spec that appears in a tab. Neither a scrape nor the hosted
 * research agent can reach those, because both read what the server sends.
 * This agent gets a real browser.
 *
 * It is registered on the Mastra instance so the research agent can attach it
 * as a sub-agent tool — but only for a group whose planned strategy is
 * `browser`. Driving a browser costs a hosted session and many model turns, so
 * it is the tier of last resort, never the default.
 *
 * ## Entitlement
 *
 * The browser makes it *possible* to get past a login, a paywall or a bot
 * check. That it is possible is exactly why the rule has to be written down:
 * this agent reads only what the owner of the run is entitled to read, and a
 * page it cannot reach resolves as unknown, with the reason attached, rather
 * than as a puzzle to be solved. The instructions below say so to the model;
 * this comment says so to the next person who edits them.
 *
 * ## Configuration
 *
 * `FirecrawlBrowser` provisions hosted Chrome sessions through the Firecrawl
 * API and drives them with the deterministic `@mastra/agent-browser` toolset,
 * so nothing has to run a browser locally — which is what makes this work on a
 * serverless deployment at all.
 *
 * Each browser group of a run gets a session of its own ({@link openRunBrowser}), so two
 * reports never act on the same page and nothing a site stores in the browser
 * reaches the next report. Each is its own `FirecrawlBrowser` rather than one
 * with `scope: 'thread'`, because that one keeps the current thread in a field
 * of the instance, which two runs at once would overwrite for each other.
 * `scope: 'shared'` means one session for all of the group's threads. A
 * session is billed by the minute until it closes, so the run closes it as soon
 * as it is done; one that is never used is never opened.
 *
 * The registered {@link browserAgent} is for running the agent by itself, as
 * Studio does. No research run uses it.
 *
 * ## Why the browser is built lazily
 *
 * `@mastra/browser-firecrawl` reads `FIRECRAWL_API_KEY` when a `FirecrawlBrowser`
 * is constructed and throws when it is missing. Built at module load, that
 * throw takes down every process that merely imports the engine, such as a
 * keyless build or a keyless `mastra dev`, though neither drives a browser.
 *
 * `Agent.browser` only accepts an instance, not a factory, so
 * {@link lazyFirecrawlBrowser} hands the agent a stand-in that builds the real
 * browser on the first property the agent reads from it, which is the first
 * time a run actually needs it. The key is read then, and a missing key fails
 * that run with the SDK's own message instead of failing the whole process.
 * The one property answered without building is `providerType`, which the
 * `Agent` constructor checks to reject CLI providers.
 */
import { randomUUID } from 'node:crypto';

import { FirecrawlBrowser, type FirecrawlBrowserConfig } from '@mastra/browser-firecrawl';
import { Agent } from '@mastra/core/agent';
import { Memory } from '@mastra/memory';

import { resolveModel } from '@prepwon/models';
import { scrapeTool } from '../tools/firecrawl.ts';
import { BLOCKED_DOMAINS_LABEL } from '../tools/filters.ts';

/** A `FirecrawlBrowser` that is constructed on first use rather than now, and how to end it. */
function lazyFirecrawlBrowser(config: FirecrawlBrowserConfig): { browser: FirecrawlBrowser; retire(): Promise<void> } {
  let real: FirecrawlBrowser | undefined;
  const instance = (): FirecrawlBrowser => (real ??= new FirecrawlBrowser(config));

  // The target only carries the prototype, so `instanceof FirecrawlBrowser`
  // holds before anything is built. Every read, write and `in` check is
  // forwarded to the real browser, with methods bound to it so their `this`
  // and private state are the real ones, not the proxy's.
  const browser = new Proxy(Object.create(FirecrawlBrowser.prototype) as FirecrawlBrowser, {
    get(_target, property) {
      if (property === 'providerType') return 'sdk';

      const target = instance();
      const value: unknown = Reflect.get(target, property, target);

      return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
    set(_target, property, value) {
      return Reflect.set(instance(), property, value);
    },
    has(_target, property) {
      return Reflect.has(instance(), property);
    },
  });

  // Retired, not only closed: a tool call still under way cannot open it again.
  return { browser, retire: async () => real?.retire() };
}

const createBrowserAgent = (browser: FirecrawlBrowser) => new Agent({
  id: 'browser',
  name: 'Browser',
  description:
    'Drives a hosted browser to read a page that only reveals the answer after interaction — a toggle, a tab, a pagination control. Use only when scraping the url returns nothing useful.',
  instructions: [
    'You read web pages that will not give up their content to a plain fetch, and you report one fact at a time.',
    '',
    'How to work:',
    '- Start from the url you were given. Use the browser tools to open it, and read the page before acting on it.',
    '- Interact only as far as the fact requires: open the tab, toggle the control, turn the page. Then read.',
    '- Prefer firecrawl-scrape when the page turns out to be static after all. It is faster and cheaper than driving the browser.',
    '- Report the value you found and the url it was on. If the page shows a different value than you expected, report what the page says.',
    '',
    'What you must not do:',
    '- Use only sources the owner of this run is entitled to use. If you were not given access to something, you do not have it.',
    '- Never bypass an access control. Do not log in, do not create an account, do not enter credentials, do not accept an invitation, do not defeat a bot check or captcha, do not evade a paywall or a rate limit, do not edit the page or its requests to reveal content the site withheld.',
    `- Never visit ${BLOCKED_DOMAINS_LABEL}. Those sites are out of scope for this pipeline.`,
    '',
    'When a page is blocked:',
    '- A login wall, a paywall, a captcha, a bot check, a geo block or a blocked domain all have the same answer: stop.',
    '- Report the value as unknown and say precisely why — which url, and which barrier. "Unknown: docs.example.com/pricing requires a signed-in account" is a correct and useful answer.',
    '- An honest unknown is worth more than a value obtained by getting around a control. Never guess a value to avoid reporting unknown.',
  ].join('\n'),
  model: resolveModel('research'),
  browser,
  /**
   * Required, not optional, for this agent.
   *
   * Configuring a browser injects Mastra's `browser-context` processor, which
   * tracks where the browser is between steps and refuses to run without
   * memory: "computeStateSignal requires Mastra memory with an active
   * resourceId and threadId". No config is passed because the default resolves
   * storage from the Mastra instance (`createResearchMastra`'s `storage`).
   *
   * A caller must therefore supply a thread and a resource — `{ memory: {
   * thread, resource } }` on a generate call. Without them the processor logs
   * that it skipped and the browser loses its place between steps.
   */
  memory: new Memory(),
  tools: { scrape: scrapeTool },
});

export const browserAgent = createBrowserAgent(lazyFirecrawlBrowser({ scope: 'shared' }).browser);

export type BrowserAgent = typeof browserAgent;

/** The browser agents of the runs under way, by the id each run puts on its request context. */
const runBrowsers = new Map<string, BrowserAgent>();

export interface RunBrowser {
  /** Goes on the request context as `RESEARCH_BROWSER_KEY`. */
  id: string;
  /** Ends the hosted session, if one was opened. Never throws: a session that could not be ended expires by itself. */
  close(): Promise<void>;
}

/** A browser agent with a hosted session of its own, for one research run. The session opens on first use. */
export function openRunBrowser(): RunBrowser {
  const id = randomUUID();
  const { browser, retire } = lazyFirecrawlBrowser({ scope: 'shared' });
  runBrowsers.set(id, createBrowserAgent(browser));
  return {
    id,
    async close() {
      runBrowsers.delete(id);
      await retire().catch((error: unknown) =>
        console.warn(`[RESEARCH] A browser session was not closed: ${error instanceof Error ? error.message : String(error)}`)
      );
    },
  };
}

/** The browser agent of the run with this id, while it is open. */
export const runBrowserAgent = (id: unknown): BrowserAgent | undefined => (typeof id === 'string' ? runBrowsers.get(id) : undefined);
