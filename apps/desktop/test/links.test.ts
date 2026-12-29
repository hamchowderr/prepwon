import { describe, expect, it } from 'vitest';

import { leaving, newWindow } from '../src/links.ts';

const APP = 'https://app.prepwon.com';

describe('where a link goes', () => {
  it('keeps the web app in the window', () => {
    expect(newWindow(`${APP}/app/calls`, APP)).toEqual({ to: 'window' });
    expect(leaving(`${APP}/sign-in`, `${APP}/app`, APP)).toEqual({ to: 'window' });
  });

  it("opens this computer's own settings, only from the web app's own link", () => {
    const link = '/app/settings/this-computer';
    expect(leaving(APP + link, `${APP}/app/settings`, APP)).toEqual({ to: 'setup' });
    expect(newWindow(`https://elsewhere.example${link}`, APP).to).toBe('browser');
  });

  it('opens other sites, emails and phone numbers outside', () => {
    for (const url of ['https://prepwon.com/', 'http://ridgeroofing.example/', 'mailto:dana@ridgeroofing.example', 'tel:+15550100']) {
      expect(newWindow(url, APP)).toEqual({ to: 'browser', url });
      expect(leaving(url, `${APP}/app/report/b1`, APP)).toEqual({ to: 'browser', url });
    }
  });

  it.each(['file:///C:/Windows/System32/calc.exe', 'ms-settings:privacy', 'javascript:alert(1)', 'data:text/html,hi', 'not a link', ''])('does nothing with %j', (url) => {
    expect(newWindow(url, APP)).toEqual({ to: 'nowhere' });
    expect(leaving(url, `${APP}/app/connections`, APP)).toEqual({ to: 'nowhere' });
  });

  it.each(['https://app.prepwon.com.evil.example/', 'https://app.prepwon.com@evil.example/', 'http://app.prepwon.com/', 'https://prepwon.com/app'])('does not take %s for the app', (url) => {
    expect(newWindow(url, APP).to).toBe('browser');
  });

  it("starts another service's sign-in again in the browser, without the page's old answer", () => {
    const google = 'https://accounts.google.com/o/oauth2/v2/auth?state=secret';
    for (const page of ['/app/connections', '/app/calendar', '/app/setup/calendar'])
      expect(leaving(google, `${APP}${page}?calendar=failed`, APP)).toEqual({ to: 'connect', url: `${APP}${page}` });
    expect(leaving(google, 'https://elsewhere.example/app/connections', APP)).toEqual({ to: 'browser', url: google });
    expect(leaving('mailto:dana@ridgeroofing.example', `${APP}/app/calendar`, APP).to).toBe('browser');
  });
});
