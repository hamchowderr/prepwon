/** `firecrawlSources` against a mocked Firecrawl SDK: the calls it makes and what it keeps. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { searchMock, scrapeMock, mapMock } = vi.hoisted(() => ({ searchMock: vi.fn(), scrapeMock: vi.fn(), mapMock: vi.fn() }));

vi.mock('firecrawl', () => ({
  Firecrawl: class {
    search = searchMock;
    scrape = scrapeMock;
    map = mapMock;
  },
}));

import { firecrawlSources, freshSources } from '../../src/fixed/sources.ts';

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('firecrawlSources', () => {
  it('sends the location and sites with a search and keeps results that have a page', async () => {
    searchMock.mockResolvedValue({
      web: [
        { url: 'https://a.example/', title: 'A', markdown: 'A page' },
        { url: 'https://b.example/', title: 'B' },
      ],
    });
    const hits = await firecrawlSources().search('roofers', { limit: 3, location: 'Springfield, IL', includeDomains: ['angi.com'] });
    expect(searchMock).toHaveBeenCalledWith('roofers', { limit: 3, location: 'Springfield, IL', includeDomains: ['angi.com'], scrapeOptions: { formats: ['markdown'] } });
    expect(hits).toEqual([{ url: 'https://a.example/', title: 'A', markdown: 'A page' }]);
  });

  it('runs an Alexandria capability and returns its data, or null on a provider error', async () => {
    scrapeMock.mockResolvedValueOnce({ alexandria: [{ provider: 'p', capability: 'c', creditsCost: 1, data: { results: [1] } }] });
    expect(await firecrawlSources().run('p', 'c', { query: 'x' })).toEqual({ results: [1] });
    expect(scrapeMock).toHaveBeenCalledWith({ alexandria: { provider: 'p', capability: 'c', options: { query: 'x' } } });
    scrapeMock.mockResolvedValueOnce({ alexandria: [{ error: { code: 'not_found', message: 'none' } }] });
    expect(await firecrawlSources().run('p', 'c', {})).toBeNull();
  });

  it('reads a page as markdown, or null when it cannot be read', async () => {
    scrapeMock.mockResolvedValueOnce({ markdown: '# Hi', metadata: { sourceURL: 'https://a.example/', title: 'Hi' } });
    expect(await firecrawlSources().scrape('https://a.example')).toEqual({ url: 'https://a.example/', title: 'Hi', markdown: '# Hi' });
    scrapeMock.mockRejectedValueOnce(Object.assign(new Error('blocked'), { status: 403 }));
    expect(await firecrawlSources().scrape('https://b.example')).toBeNull();
  });

  it('asks for a fresh copy of each page only when told to, and falls back to the stored one', async () => {
    const page = { markdown: '# Hi', metadata: { sourceURL: 'https://a.example/', title: 'Hi' } };
    scrapeMock.mockResolvedValue(page);
    searchMock.mockResolvedValue({ web: [] });
    await firecrawlSources().scrape('https://a.example');
    expect(scrapeMock.mock.lastCall![1]).not.toHaveProperty('maxAge');

    const fresh = freshSources(firecrawlSources());
    await fresh.scrape('https://a.example');
    expect(scrapeMock.mock.lastCall![1]).toMatchObject({ maxAge: 0 });
    await fresh.search('roofers', { limit: 3 });
    expect(searchMock.mock.lastCall![1].scrapeOptions).toEqual({ formats: ['markdown'], maxAge: 0 });

    scrapeMock.mockRejectedValueOnce(Object.assign(new Error('blocked'), { status: 403 }));
    expect(await fresh.scrape('https://a.example')).toMatchObject({ title: 'Hi' });
    expect(scrapeMock.mock.lastCall![1]).not.toHaveProperty('maxAge');
  });

  it('lists the site links from a map', async () => {
    mapMock.mockResolvedValue({ links: [{ url: 'https://a.example/' }, { url: 'https://a.example/about' }] });
    expect(await firecrawlSources().map('https://a.example/')).toEqual(['https://a.example/', 'https://a.example/about']);
    expect(mapMock).toHaveBeenCalledWith('https://a.example/', { limit: 200 });
  });
});
