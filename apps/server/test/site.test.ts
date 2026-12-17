import { describe, expect, it } from 'vitest';
import { siteHost, siteUrl } from '../src/site.ts';

describe('saved websites', () => {
  it('reads a bare host as an https address', () => {
    expect(siteUrl('acme.com')).toBe('https://acme.com/');
    expect(siteUrl(' Acme.com/About/ ')).toBe('https://acme.com/About/');
    expect(siteUrl('http://shop.acme.com')).toBe('https://shop.acme.com/');
    expect(siteUrl('https://www.acme.com/')).toBe('https://www.acme.com/');
  });

  it('refuses what is not a web address', () => {
    expect(siteUrl('')).toBeUndefined();
    expect(siteUrl('not a url')).toBeUndefined();
    expect(siteUrl('localhost')).toBeUndefined();
    expect(siteUrl('ftp://acme.com')).toBeUndefined();
  });

  it('reads the host, without www', () => {
    expect(siteHost('www.acme.com')).toBe('acme.com');
    expect(siteHost('https://shop.acme.com/x')).toBe('shop.acme.com');
    expect(siteHost('nope')).toBeUndefined();
  });
});
