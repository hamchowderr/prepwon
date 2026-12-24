/**
 * Each research run drives a hosted browser session of its own and ends it.
 *
 * `FirecrawlBrowser` is replaced by a stand-in that opens no session and
 * records which instance was launched, driven and closed. Model calls are
 * answered by AIMock (`test/fixtures/aimock/browser-run.json`): the research
 * agent delegates to the browser agent, which opens one page.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface Session {
  opened: number;
  closed: number;
  pages: string[];
}

const { sessions, page } = vi.hoisted(() => ({
  sessions: [] as Session[],
  /** What opening a page does; a test replaces it. */
  page: { open: async (_session: Session): Promise<void> => {} },
}));

vi.mock('firecrawl', () => ({ Firecrawl: class { search = async () => ({ web: [] }); } }));

vi.mock('@mastra/browser-firecrawl', async () => {
  const { MastraBrowser } = await import('@mastra/core/browser');
  const { createTool } = await import('@mastra/core/tools');
  const { z } = await import('zod');
  class FirecrawlBrowser extends (MastraBrowser as unknown as new (config: object) => Record<string, any>) {
    id = `stand-in-${sessions.length}`;
    name = 'FirecrawlBrowser';
    provider = 'firecrawl/browser-sandbox';
    session: Session = { opened: 0, closed: 0, pages: [] };
    constructor(config: object) {
      super(config);
      sessions.push(this.session);
    }
    async doLaunch() {
      this.session.opened++;
    }
    async doClose() {
      if (this.session.opened) this.session.closed++;
    }
    async checkBrowserAlive() {
      return true;
    }
    async getBrowserState() {
      return null;
    }
    getBrowserStateForThread() {
      return null;
    }
    async getActivePage() {
      return null;
    }
    async getCurrentUrl() {
      return null;
    }
    getTools() {
      return {
        browser_goto: createTool({
          id: 'browser_goto',
          description: 'Open a page',
          inputSchema: z.object({ url: z.string() }),
          execute: async ({ url }) => {
            await this.launch();
            this.session.pages.push(url);
            await page.open(this.session);
            return { url };
          },
        }),
      };
    }
  }
  return { FirecrawlBrowser };
});

import { openRunBrowser, runBrowserAgent } from '../../src/agents/browser.ts';
import type { EnrichRowInputType } from '../../src/schemas.ts';
import { mastra } from '../mastra.ts';

const input = (rowIndex: number): EnrichRowInputType => {
  const field = { name: 'team_price', displayName: 'Team Price', description: 'Price of the team plan', type: 'string' as const };
  return {
    sessionId: `session-${rowIndex}`,
    rowIndex,
    email: 'hello@firecrawl.dev',
    fields: [field],
    plan: {
      fields: [{ ...field, examples: [], strategy: 'browser' }],
      groups: [
        { id: 'price', label: 'Price behind a toggle', fieldNames: ['team_price'], strategy: 'browser', queries: ['{company} pricing'], preferredSources: [], instructions: 'Use the pricing page.' },
      ],
      interpretation: 'One group that needs a browser.',
    },
  };
};

const start = async (rowIndex: number) => (await mastra.getWorkflow('enrichRow').createRun()).start({ inputData: input(rowIndex) });

beforeEach(() => {
  sessions.length = 0;
  page.open = async () => {};
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('the browser of a research run', () => {
  it('is its own when two runs go at once, and both are closed', async () => {
    // Each page stays open until both runs have one.
    let bothOpen!: () => void;
    const both = new Promise<void>((resolve) => (bothOpen = resolve));
    let open = 0;
    page.open = async () => {
      if (++open === 2) bothOpen();
      await both;
    };
    const results = await Promise.all([start(1), start(2)]);
    expect(results.map((r) => r.status)).toEqual(['success', 'success']);
    expect(sessions).toEqual([
      { opened: 1, closed: 1, pages: ['https://toggle.example/pricing'] },
      { opened: 1, closed: 1, pages: ['https://toggle.example/pricing'] },
    ]);
  }, 60_000);

  it('is closed when the run fails or is stopped part way', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    page.open = async () => {
      throw new Error('The page crashed');
    };
    await start(1);
    expect(sessions).toEqual([{ opened: 1, closed: 1, pages: ['https://toggle.example/pricing'] }]);

    sessions.length = 0;
    const run = await mastra.getWorkflow('enrichRow').createRun();
    page.open = async () => {
      await run.cancel();
    };
    const result = await run.start({ inputData: input(2) });
    expect(result.status).not.toBe('success');
    await vi.waitFor(() => expect(sessions).toEqual([{ opened: 1, closed: 1, pages: ['https://toggle.example/pricing'] }]));
  }, 60_000);

  it('opens no session when it is not used, and cannot be used after it is closed', async () => {
    const unused = openRunBrowser();
    await unused.close();
    expect(sessions).toEqual([]);

    const used = openRunBrowser();
    const agent = runBrowserAgent(used.id)!;
    await agent.browser!.launch();
    await used.close();
    expect(sessions).toEqual([{ opened: 1, closed: 1, pages: [] }]);
    expect(runBrowserAgent(used.id)).toBeUndefined();
    await expect(agent.browser!.launch()).rejects.toThrow(/retired/);
    expect(sessions).toHaveLength(1);
  });

  it('does not fail the run when the session cannot be closed', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const browser = openRunBrowser();
    const agent = runBrowserAgent(browser.id)!;
    vi.spyOn(Object.getPrototypeOf(agent.browser!), 'retire').mockRejectedValue(new Error('Service unavailable'));
    await agent.browser!.launch();
    await expect(browser.close()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('was not closed: Service unavailable'));
  });
});
