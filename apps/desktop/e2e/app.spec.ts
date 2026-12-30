import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { _electron, type ElectronApplication, expect, type Page, test } from '@playwright/test';

import { CALL_ID } from '../../web/e2e/api-stub.ts';
import { base, moveCall, seedBooking, seedCallsList, signUp } from '../../web/e2e/helpers.ts';
import type { fakeSdk } from '../test/fake-sdk.ts';

let folder: string;
let open: ElectronApplication | null = null;
const settings = () => join(folder, 'settings.json');

test.beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'prepwon-desktop-'));
  // Set up already, except where a test is about setup.
  writeFileSync(settings(), '{"done":true}');
});
test.afterEach(async () => {
  await quit();
  rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
});

/** What the tests write down inside the app: the menu by the clock, and what it sent to the browser. */
type Seen = typeof globalThis & { menu?: Electron.Menu; opened: string[]; told: string[]; login: Electron.Settings[]; reply: number; recall: ReturnType<typeof fakeSdk> };

/** Opens Prepwon with this test's own data folder. Nothing it sends to the browser really opens. */
async function launch(url: string, ...args: string[]): Promise<ElectronApplication> {
  const app = await _electron.launch({
    // Linux will not run Chromium's sandbox as root; Windows runs with it.
    args: ['.', `--user-data-dir=${folder}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : []), ...args],
    cwd: join(import.meta.dirname, '..'),
    env: { ...(process.env as Record<string, string>), PREPWON_APP_URL: url, PREPWON_CHECK_MS: '200', PREPWON_RECALL_SDK: pathToFileURL(join(import.meta.dirname, 'stand-in-recall.ts')).href },
  });
  open = app;
  await app.evaluate(({ app: a, shell, dialog, systemPreferences, Tray }) => {
    const seen = globalThis as Seen;
    seen.opened = [];
    seen.told = [];
    seen.login = [];
    seen.reply = 0;
    // The computer running the tests may block its own.
    systemPreferences.getMediaAccessStatus = () => 'granted';
    a.setLoginItemSettings = (login) => void seen.login.push(login);
    shell.openExternal = async (to) => void seen.opened.push(to);
    dialog.showMessageBox = (async (...given: unknown[]) => {
      seen.told.push((given.at(-1) as Electron.MessageBoxOptions).message);
      return { response: seen.reply, checkboxChecked: false };
    }) as typeof dialog.showMessageBox;
    const set = Tray.prototype.setContextMenu;
    Tray.prototype.setContextMenu = function (menu) {
      seen.menu = menu ?? undefined;
      return set.call(this, menu);
    };
  });
  return app;
}

async function start(url = base()): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await launch(url);
  const page = await app.firstWindow();
  // Electron 45 can crash when Playwright is attached and a second window opens before this one has loaded.
  await page.waitForLoadState();
  return { app, page };
}

async function quit() {
  const app = open;
  open = null;
  // A test that failed half way may leave a recording going: quit now.
  await app?.evaluate(() => void ((globalThis as Seen).reply = 2)).catch(() => {});
  await app?.close();
}

const opened = (app: ElectronApplication) => app.evaluate(() => (globalThis as Seen).opened);
const told = (app: ElectronApplication) => app.evaluate(() => (globalThis as Seen).told);
const menu = (app: ElectronApplication) => app.evaluate(() => (globalThis as Seen).menu?.items.filter((i) => i.type !== 'separator').map((i) => i.label) ?? []);
const press = (app: ElectronApplication, label: string) => app.evaluate((_, l) => (globalThis as Seen).menu!.items.find((i) => i.label === l)!.click(), label);
const showing = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.isVisible()));

/** The window's own address: Playwright's waits on a page change the app stopped. */
const address = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.webContents.getURL()));

test('signs in with an emailed code, opens every page, and is still signed in the next time', async () => {
  test.setTimeout(120_000);
  let { app, page } = await start();
  await expect(page).toHaveURL(/\/sign-in/);
  await expect.poll(() => menu(app)).toEqual(['Open Prepwon', 'Quit Prepwon']);
  await signUp(page, 'desktop@agency.example', 'Desktop Agency');
  await expect.poll(() => menu(app)).toEqual(['No Calls Booked', 'Open Prepwon', 'Record A Conversation In Person', 'Record A Call In Another App', 'Stop Watching For Calls Today', 'Recording Settings', 'Quit Prepwon']);

  const links = await page.getByLabel('App', { exact: true }).getByRole('link').evaluateAll((all) => [...new Set(all.map((a) => a.getAttribute('href')!))]);
  expect(links.length).toBeGreaterThan(5);
  for (const path of [...links, '/app/settings']) {
    await page.goto(base() + path);
    await expect(page).toHaveURL(base() + path);
    await expect(page.getByRole('heading').first()).toBeVisible();
  }
  // The page is a website: nothing of the computer is reachable from it.
  expect(await page.evaluate(() => [typeof (globalThis as Record<string, unknown>).require, typeof (globalThis as Record<string, unknown>).process])).toEqual(['undefined', 'undefined']);

  await quit();
  ({ app, page } = await start());
  await expect(page).toHaveURL(`${base()}/app`);
});

test('the menu shows the next call, and closing the window keeps it there', async () => {
  const { app, page } = await start();
  await signUp(page, 'desktop-menu@agency.example', 'Menu Agency');
  await seedCallsList('Menu Agency');
  await page.reload();
  await expect.poll(() => menu(app)).toEqual(['Next Call: Dana Ortiz', expect.stringMatching(/^(Tomorrow|\w+, \w+ \d+) at /), 'Read Report', 'Open Prepwon', 'Record A Conversation In Person', 'Record A Call In Another App', 'Stop Watching For Calls Today', 'Recording Settings', 'Quit Prepwon']);

  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
  expect(await showing(app)).toEqual([false]);
  await press(app, 'Read Report');
  await expect(page).toHaveURL(`${base()}/app/report/cl1`);
  expect(await showing(app)).toEqual([true]);

  // Opening Prepwon a second time shows the window already there.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
  await app.evaluate(({ app: a }) => a.emit('second-instance'));
  expect(await showing(app)).toEqual([true]);

  const gone = app.waitForEvent('close');
  await press(app, 'Quit Prepwon').catch(() => {});
  await gone;
  open = null;
});

test('other sites open in the browser, and connecting an account starts there', async () => {
  const { app, page } = await start();
  await signUp(page, 'desktop-links@agency.example', 'Links Agency');
  const follow = (href: string, target = '') =>
    page.evaluate(([h, t]) => {
      const a = Object.assign(document.createElement('a'), { href: h, target: t });
      document.body.append(a);
      a.click();
      a.remove();
    }, [href, target] as const);
  await follow('https://ridgeroofing.example/', '_blank');
  await expect.poll(() => opened(app)).toEqual(['https://ridgeroofing.example/']);
  await follow('https://ridgeroofing.example/about');
  await expect.poll(() => opened(app)).toHaveLength(2);
  await follow('mailto:dana@ridgeroofing.example');
  await expect.poll(() => opened(app)).toHaveLength(3);
  await follow('file:///etc/hosts', '_blank');
  expect(await address(app)).toEqual([`${base()}/app`]);
  expect(await opened(app)).toHaveLength(3);

  await page.goto(`${base()}/app/connections`);
  await page.getByRole('link', { name: /HubSpot/ }).click();
  await page.getByRole('button', { name: 'Connect HubSpot' }).click();
  await expect.poll(() => told(app)).toEqual(['Finish Connecting In Your Browser']);
  expect((await opened(app)).slice(3)).toEqual([expect.stringMatching(new RegExp(`^${base()}/app/connections`))]);
  expect(await address(app)).toEqual([expect.stringMatching(new RegExp(`^${base()}/app/connections`))]);
});

test('sets recording up once, after the first sign-in, and changes it later from Settings', async () => {
  test.setTimeout(120_000);
  rmSync(settings());
  let { app, page } = await start();
  await expect(page).toHaveURL(/\/sign-in/);
  expect(app.windows()).toHaveLength(1);
  const opening = app.waitForEvent('window');
  await signUp(page, 'desktop-setup@agency.example', 'Setup Agency');
  let setup = await opening;
  const allow = (name: string) => setup.getByRole('button', { name, exact: true });
  const flip = (name: string) => setup.getByRole('switch', { name });
  await expect(setup.getByRole('heading', { name: 'Let Prepwon Hear Your Calls' })).toBeVisible();
  await expect(allow('Zoom')).toHaveText('Allow');
  await expect(setup.getByText('Your Microphone Is Blocked')).toBeHidden();
  if (process.env.SHOTS_DIR) await setup.screenshot({ path: join(process.env.SHOTS_DIR, 'setup.png') });

  // Not while a call is open.
  await app.evaluate(() => (globalThis as Seen).recall.meeting('w1', true));
  await allow('Zoom').click();
  await expect(setup.getByText("You're in a call. Allow this after it ends.")).toBeVisible();
  expect(await told(app)).toEqual([]);
  await app.evaluate(() => (globalThis as Seen).recall.meeting('w1', false));
  await allow('Zoom').click();
  await expect(allow('Zoom')).toHaveText('Allowed');
  await expect(allow('Google Meet')).toHaveText('Allow');
  expect(await told(app)).toEqual(['Zoom May Close And Reopen']);
  expect(await app.evaluate(() => (globalThis as Seen).recall.requests)).toEqual(['zoom-raw-media']);

  for (const name of ['Open Prepwon When My Computer Starts', 'Remind Me To Ask Before Recording', 'Post A Recording Note In The Meeting Chat', 'Hide The Questions When I Share My Screen'])
    await expect(flip(name)).toBeChecked();
  await flip('Post A Recording Note In The Meeting Chat').click();
  await expect(flip('Post A Recording Note In The Meeting Chat')).not.toBeChecked();
  expect(await app.evaluate(() => (globalThis as Seen).login)).toEqual([]);
  let closed = setup.waitForEvent('close');
  await setup.getByRole('button', { name: 'Finish Setup' }).click().catch(() => {});
  await closed;
  expect(await app.evaluate(() => (globalThis as Seen).login.map((l) => [l.openAtLogin, l.args?.at(-1)]))).toEqual([[true, '--hidden']]);
  expect(JSON.parse(readFileSync(settings(), 'utf8'))).toEqual({
    done: true,
    apps: { meet: false, zoom: true, teams: false },
    switches: { openAtStart: true, remindToAsk: true, chatNote: false, hideQuestions: true },
  });

  await quit();
  ({ app, page } = await start());
  await expect.poll(() => menu(app)).toContain('Recording Settings');
  expect(app.windows()).toHaveLength(1);
  await page.goto(`${base()}/app/settings`);
  const again = app.waitForEvent('window');
  // Not .click(), which waits for the page change the app stops.
  await page.getByRole('link', { name: 'Recording On This Computer' }).evaluate((a: HTMLElement) => a.click());
  setup = await again;
  await expect(allow('Zoom')).toHaveText('Allowed');
  await expect(flip('Post A Recording Note In The Meeting Chat')).not.toBeChecked();
  await flip('Open Prepwon When My Computer Starts').click();
  await expect.poll(() => app.evaluate(() => (globalThis as Seen).login.map((l) => l.openAtLogin))).toEqual([false]);
  closed = setup.waitForEvent('close');
  await setup.getByRole('button', { name: 'Done' }).click().catch(() => {});
  await closed;
  // On a Mac the page is gone a moment before its window.
  await expect.poll(() => address(app)).toEqual([`${base()}/app/settings`]);
});

test('names a blocked microphone, and opens the Windows setting for it', async () => {
  rmSync(settings());
  const { app, page } = await start();
  // Only Windows and Mac answer this; elsewhere the app does not ask.
  await app.evaluate(({ systemPreferences }) => {
    Object.defineProperty(process, 'platform', { value: 'win32' });
    systemPreferences.getMediaAccessStatus = () => 'denied';
    // The last Windows 10 that can't leave a window out of a shared screen.
    const os = process.getBuiltinModule('node:os');
    os.release = () => '10.0.18363';
    process.getBuiltinModule('node:module').syncBuiltinESMExports();
  });
  const opening = app.waitForEvent('window');
  await signUp(page, 'desktop-microphone@agency.example', 'Microphone Agency');
  const setup = await opening;
  await expect(setup.getByText('Your Microphone Is Blocked')).toBeVisible();
  await expect(setup.getByText("This version of Windows can't hide the question window.")).toBeVisible();
  await setup.getByRole('button', { name: 'Open Windows Settings' }).click();
  await expect.poll(() => opened(app)).toEqual(['ms-settings:privacy-microphone']);
  // Allowed in Windows, then back in this window.
  await app.evaluate(({ BrowserWindow, systemPreferences }) => {
    systemPreferences.getMediaAccessStatus = () => 'granted';
    for (const w of BrowserWindow.getAllWindows()) w.emit('focus');
  });
  await expect(setup.getByText('Your Microphone Is Blocked')).toBeHidden();
  if (process.env.SHOTS_DIR) await setup.screenshot({ path: join(process.env.SHOTS_DIR, 'setup-after.png') });
});

test('speaks of the Mac on a Mac, and never of Windows', async () => {
  rmSync(settings());
  const { app, page } = await start();
  await app.evaluate(({ systemPreferences }) => {
    Object.defineProperty(process, 'platform', { value: 'darwin' });
    systemPreferences.getMediaAccessStatus = () => 'denied';
  });
  const opening = app.waitForEvent('window');
  await signUp(page, 'desktop-mac@agency.example', 'Mac Agency');
  const setup = await opening;
  await expect(setup.getByText('In Chrome, Arc, Brave, Comet or Dia')).toBeVisible();
  await expect(setup.getByText('A Mac can still show the question window')).toBeVisible();
  await expect(setup.getByText('Turn on Prepwon in System Settings.')).toBeVisible();
  await expect(setup.getByText('Windows')).toHaveCount(0);
  if (process.env.SHOTS_DIR) await setup.screenshot({ path: join(process.env.SHOTS_DIR, 'setup-mac.png') });
  await setup.getByRole('button', { name: 'Open Settings' }).click();
  await expect.poll(() => opened(app)).toEqual(['x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone']);
});

/** Its process is gone, and with it the hold on being the only copy: `close` comes earlier. */
const ended = (app: ElectronApplication) => new Promise((done) => app.process().once('exit', done));

/** The call's window is over the meeting and as tall as what it says, or as tall as fits on a small screen. */
const shot = async (win: Page, name: string) => {
  const spare = async () => {
    const window = await open!.evaluate(({ BrowserWindow, screen }) => {
      const w = BrowserWindow.getAllWindows().find((x) => x.isAlwaysOnTop() && x.isVisible());
      return w && { height: w.getContentBounds().height, most: screen.getDisplayMatching(w.getBounds()).workArea.height - 48 };
    });
    return window ? window.height - Math.min(window.most, await win.evaluate(() => Math.ceil(document.body.getBoundingClientRect().height))) : null;
  };
  await expect.poll(spare).toBe(0);
  if (process.env.SHOTS_DIR) await win.screenshot({ path: join(process.env.SHOTS_DIR, `${name}.png`) });
};

test('asks about each call that opens, and records only what the rep picks', async () => {
  test.setTimeout(120_000);
  writeFileSync(settings(), JSON.stringify({ done: true, apps: { meet: true, zoom: true } }));
  const { app, page } = await start();
  await signUp(page, 'desktop-calls@agency.example', 'Calls Agency');
  await seedBooking('Calls Agency');
  await moveCall('Calls Agency', 1);
  const meeting = (id: string, isOpen: boolean, platform: string) => app.evaluate((_, m) => (globalThis as Seen).recall.meeting(...m), [id, isOpen, platform] as const);
  const started = () => app.evaluate(() => (globalThis as Seen).recall.started);
  /** The window a call brings up. */
  const asked = async (id: string, platform = 'google-meet') => {
    const opening = app.waitForEvent('window');
    await meeting(id, true, platform);
    const win = await opening;
    await expect(win.getByRole('heading', { name: 'Which Call Is This?' })).toBeVisible();
    return win;
  };
  const answer = async (win: Page, name: string) => {
    const closed = win.waitForEvent('close');
    await win.getByRole('button', { name }).click().catch(() => {});
    await closed;
  };
  await expect.poll(() => app.evaluate(() => Boolean((globalThis as Seen).recall))).toBe(true);

  // An app the rep did not allow says nothing.
  await meeting('t1', true, 'teams');

  let call = await asked('m1');
  const button = (name: string) => call.getByRole('button', { name });
  for (const name of ['Record On This Computer', 'Send Meeting Bot', "Don't Record"]) await expect(button(name)).toBeDisabled();
  await shot(call, 'call-asks');
  await call.getByRole('radio', { name: /Dana Ortiz/ }).check();
  await shot(call, 'call-picked');
  await button('Record On This Computer').click();
  await expect(call.getByRole('heading', { name: 'Ask Before You Record' })).toBeVisible();
  await expect(call.getByRole('status')).toHaveText('Not Recording');
  await expect(call.getByText('Prepwon also posts a note in the meeting chat')).toBeVisible();
  await shot(call, 'call-ask-first');
  await button('Dana Said No').click();
  await expect(call.getByRole('heading', { name: 'Nothing Is Being Recorded' })).toBeVisible();
  // The rep goes through the questions alone.
  await expect(call.getByText('Your questions stay here for the call.')).toBeVisible();
  const alone = call.locator('#by-hand');
  await expect(alone).toContainText(/What The Call Is For · 1 Of \d+/);
  await button('Next Question').press('Enter');
  await expect(alone).toContainText(/Have A Pen Ready · 2 Of \d+/);
  await shot(call, 'call-said-no');
  await button('Back').press('Enter');
  await expect(alone).toContainText('What The Call Is For');
  await button('Shrink').press('Enter');
  await expect(call.locator('header')).toContainText('Today I want to understand how your business runs');
  await button('Next Question').press('Enter');
  await expect(call.locator('header')).toContainText('Do you have a pen and paper close by?');
  await shot(call, 'call-bar-alone');
  await button('Open').press('Enter');
  expect(await started()).toEqual([]);
  await button('Ask Again').click();
  await button('Dana Said Yes').click();
  await expect(call.getByRole('status')).toHaveText('Recording');
  await expect(call.locator('header')).toContainText('Ridge Roofing Co');
  // The same call on its web page asks the same thing, and both follow the prospect.
  await page.goto(`${base()}/app/live/${CALL_ID}`);
  const live = call.locator('#live');
  const same = async (label: string) => {
    await expect(live).toContainText(label);
    await expect(page.getByTestId('ask-next')).toContainText(label);
    await expect(live.locator('.ask blockquote').first()).toHaveText(await page.getByTestId('ask-next').getByRole('heading').innerText());
  };
  await expect(live).toContainText('Open The Call');
  await shot(call, 'call-recording');
  const nextStep = async () => expect((await fetch(`${process.env.PREPWON_E2E_API}/__step`, { method: 'POST' })).ok).toBe(true);
  await nextStep();
  await same('Ask Next · Ask For A Real Example');
  await expect(live.getByRole('row', { name: /^Leads/ })).toHaveText('Leads600Said');
  await shot(call, 'call-question');
  const box = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.isAlwaysOnTop())!.getBounds());
  const before = await box();
  await button('Shrink').press('Enter');
  await expect(call.locator('header')).toContainText('When was the last time that happened?');
  await expect(live).toBeHidden();
  await shot(call, 'call-bar');
  const small = await box();
  expect(small.height).toBeLessThan(120);
  expect(small.x + small.width).toBe(before.x + before.width);
  // Moved to the bottom of the screen, it still opens whole.
  await app.evaluate(({ BrowserWindow, screen }) => {
    const { x, y, height } = screen.getPrimaryDisplay().workArea;
    BrowserWindow.getAllWindows().find((w) => w.isAlwaysOnTop())!.setPosition(x + 40, y + height - 90);
  });
  for (let i = 0; i < 3; i++) await nextStep();
  await expect(call.locator('header')).not.toContainText('When was the last time that happened?');
  await expect(button('Open')).toBeFocused();
  await call.keyboard.press('Enter');
  await expect(live).toContainText('Gap Found · Conversion');
  await shot(call, 'call-gap');
  // Either one can hear of the last step first, so read both again until they agree.
  await expect(async () => {
    const [label, question] = await Promise.all([page.getByTestId('ask-next').locator('p').first().textContent(), page.getByTestId('ask-next').getByRole('heading').innerText()]);
    await expect(live).toContainText(label!, { timeout: 500 });
    await expect(live.locator('.ask blockquote').first()).toHaveText(question, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await button('Shrink').click();
  expect(await started()).toEqual(['m1 token-bk1']);
  await app.evaluate(() => {
    const { recall } = globalThis as Seen;
    // A minute into the call.
    const now = Date.now;
    Date.now = () => now() + 60_000;
    recall.join('m1', 7, 'Lee Park');
    recall.note('m1', 'timeout');
  });
  await expect(call.getByRole('heading', { name: 'Lee Park Just Joined' })).toBeVisible();
  await expect(call.getByText("The note didn't post in the meeting chat.")).toBeVisible();
  // It opened by itself, because someone has to be asked.
  await expect(button('End Recording')).toBeInViewport({ ratio: 1 });
  await shot(call, 'call-late');
  await button('They Said Yes').click();
  await expect(call.getByRole('heading', { name: 'Lee Park Just Joined' })).toBeHidden();
  await expect(call.getByRole('status')).toHaveText('Recording');
  await button('End Recording').click();
  // Then it says when the recording is saved, and brings the notes.
  await expect(call.getByRole('heading', { name: 'Your Notes Are Ready' })).toBeVisible();
  await shot(call, 'saves-ready');
  await answer(call, 'Read Notes');
  await expect(page).toHaveURL(/\/app\/report\/bk1$/);
  expect(await app.evaluate(() => (globalThis as Seen).recall.stopped)).toEqual(['m1']);
  await meeting('m1', false, 'google-meet');

  // Someone new is recorded first and named after the call.
  call = await asked('z1', 'zoom');
  await call.getByRole('radio', { name: /A New Prospect/ }).check();
  await expect(button('Send Meeting Bot')).toBeDisabled();
  await button('Record On This Computer').click();
  await button('They Said Yes').first().click();
  await expect(call.getByRole('status')).toHaveText('Recording');
  expect((await started()).at(-1)).toBe('z1 token-new');
  await app.evaluate(() => {
    const { recall } = globalThis as Seen;
    recall.meeting('z1', false);
    recall.ended('z1');
  });
  await expect(call.getByRole('heading', { name: 'Who Was That Call With?' })).toBeVisible();
  await shot(call, 'call-named');
  await call.getByRole('textbox', { name: 'Name' }).fill('Nia Cole');
  await button('Save').click();
  await expect(call.getByText('Nia Cole')).toBeVisible();
  await answer(call, 'Close');
  await page.goto(`${base()}/app/report/named`);
  await expect(page.getByText('Nia Cole').first()).toBeVisible();

  for (const [id, by] of [['m2', "Don't Record"], ['m3', "This Isn't A Sales Call"], ['m4', 'Send Meeting Bot']] as const) {
    call = await asked(id);
    await call.getByRole('radio', { name: /Dana Ortiz/ }).check();
    await answer(call, by);
    // More news of the same call does not ask again.
    await meeting(id, true, 'google-meet');
  }
  expect(await started()).toHaveLength(2);

  const only = app.windows().length;
  await press(app, 'Stop Watching For Calls Today');
  await meeting('m5', true, 'google-meet');
  await expect.poll(() => menu(app)).toContain('Watch For Calls Again');
  expect(app.windows()).toHaveLength(only);
  const opening = app.waitForEvent('window');
  await press(app, 'Watch For Calls Again');
  call = await opening;
  await answer(call, "This Isn't A Sales Call");
});

test('finishes a recording that was cut off, by the internet, a quit or a crash', async () => {
  test.setTimeout(120_000);
  writeFileSync(settings(), JSON.stringify({ done: true, apps: { meet: true, zoom: true } }));
  let { app, page } = await start();
  await signUp(page, 'desktop-saves@agency.example', 'Saves Agency');
  await seedBooking('Saves Agency');
  await moveCall('Saves Agency', 1);
  const answers = async (state: string) => expect((await fetch(`${process.env.PREPWON_E2E_API}/__recording?state=${state}`, { method: 'POST' })).ok).toBe(true);
  await answers('saving');
  const record = async (id: string) => {
    await expect.poll(() => app.evaluate(() => Boolean((globalThis as Seen).recall))).toBe(true);
    const opening = app.waitForEvent('window');
    await app.evaluate((_, m) => (globalThis as Seen).recall.meeting(m, true, 'google-meet'), id);
    const win = await opening;
    await win.getByRole('radio', { name: /A New Prospect/ }).check();
    await win.getByRole('button', { name: 'Record On This Computer' }).click();
    await win.getByRole('button', { name: 'They Said Yes' }).first().click();
    await expect(win.getByRole('button', { name: 'End Recording' })).toBeVisible();
    return win;
  };
  const says = (win: Page, name: string | RegExp) => expect(win.getByRole('heading', { name })).toBeVisible();

  try {
    let call = await record('m1');
    // On a Mac, news can arrive while the window is still being drawn. The newest has to be what shows.
    await app.evaluate(({ BrowserWindow }) => {
      const { recall } = globalThis as Seen;
      const w = BrowserWindow.getAllWindows().find((x) => x.isAlwaysOnTop())!;
      const protect = w.setContentProtection.bind(w);
      w.setContentProtection = (on) => {
        w.setContentProtection = protect;
        recall.network('disconnected');
        protect(on);
      };
      recall.network('reconnected');
    });
    await expect(call.getByText("Your internet dropped. If it isn't back in a minute, recording stops.")).toBeVisible();
    await shot(call, 'stop-offline');
    await app.evaluate(() => (globalThis as Seen).recall.ended('m1'));
    await says(call, /^Recording Stopped At \d+:\d\d [AP]M$/);
    await expect(call.locator('#sign')).toHaveText('Not Recording');
    await shot(call, 'stop-again');
    await call.getByRole('textbox', { name: 'Their Name' }).fill('Nia Cole');
    await call.keyboard.press('Enter');
    await expect(call.getByRole('button', { name: 'End Recording' })).toBeVisible();
    await expect(call.locator('header')).toContainText('Nia Cole');

    // Quitting asks first, and by itself changes nothing.
    const quits = (reply: number) =>
      app.evaluate(({ app: a }, r) => {
        (globalThis as Seen).reply = r;
        a.quit();
      }, reply);
    await quits(0);
    await expect.poll(() => told(app)).toEqual(['This Call Is Being Recorded']);
    await expect(call.locator('#sign')).toHaveText('Recording');

    await quits(1);
    await says(call, 'Saving The Recording');
    await shot(call, 'saves-saving');
    await quits(0);
    await expect.poll(() => told(app)).toEqual(['This Call Is Being Recorded', 'This Call Is Being Recorded', 'Your Recording Is Still Saving']);
    await expect(call.getByText('Nia Cole')).toBeVisible();
    // It leaves by itself once that is saved.
    const gone = ended(app);
    await app.evaluate(({ app: a }) => {
      (globalThis as Seen).reply = 1;
      setTimeout(() => a.quit(), 0);
    });
    await expect.poll(() => told(app)).toHaveLength(4);
    await answers('saved');
    await gone;

    // A crash in the middle of a call.
    await answers('saving');
    ({ app, page } = await start());
    call = await record('m2');
    const crashed = ended(app);
    // On Windows Playwright starts the app through a shell, and killing that would leave the app running.
    process.kill(await app.evaluate(() => process.pid), 'SIGKILL');
    await crashed;
    open = null;
    app = await launch(base());
    const found = async () => {
      for (const w of app.windows()) if (await w.getByRole('heading', { name: 'Prepwon Closed During A Recording' }).isVisible()) return w;
      return null;
    };
    await expect.poll(found).not.toBeNull();
    call = (await found())!;
    await expect(call.locator('.saves')).toContainText('A New Prospect');
    await shot(call, 'saves-crashed');
    await answers('lost');
    await says(call, "A Recording Wasn't Saved");
    await expect(call.locator('.saves')).toContainText('Not Saved');
    await shot(call, 'saves-lost');
    const closed = call.waitForEvent('close');
    await call.getByRole('button', { name: 'Close' }).click().catch(() => {});
    await closed;
  } finally {
    await answers('ready');
  }
});

test('starts without a window when Windows opens it', async () => {
  const app = await launch(base(), '--hidden');
  await expect.poll(() => app.evaluate(({ app: a }) => a.isReady())).toBe(true);
  expect(await showing(app)).toEqual([]);
  await app.evaluate(({ app: a }) => a.emit('second-instance'));
  await expect.poll(() => showing(app)).toEqual([true]);
});

test('says when it has no internet, and opens the app once it is back', async () => {
  // A port nothing listens on yet.
  const server = createServer((_req, res) => res.end('<h1>Back</h1>'));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  await new Promise((r) => server.close(r));
  const { page } = await start(`http://127.0.0.1:${port}`);
  await expect(page.getByRole('heading', { name: "Prepwon Can't Connect" })).toBeVisible();
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', r));
  await page.getByRole('link', { name: 'Try Again' }).click();
  await expect(page.getByRole('heading', { name: 'Back' })).toBeVisible();
  server.closeAllConnections();
  server.close();
});

test('records a conversation in person, from the menu to its notes', async () => {
  test.setTimeout(60_000);
  const { app, page } = await start();
  await signUp(page, 'desktop-room@agency.example', 'Room Agency');
  await seedBooking('Room Agency');
  await moveCall('Room Agency', 1);
  const ways = ['Record A Conversation In Person', 'Record A Call In Another App'];
  await expect.poll(() => menu(app)).toEqual(expect.arrayContaining(ways));
  await expect.poll(() => app.evaluate(() => Boolean((globalThis as Seen).recall))).toBe(true);
  const bringUp = async (way: string) => {
    const opening = app.waitForEvent('window');
    await press(app, way);
    const win = await opening;
    await expect(win.getByRole('heading', { name: 'Which Call Is This?' })).toBeVisible();
    return win;
  };
  const started = () => app.evaluate(() => (globalThis as Seen).recall.started);

  // It can be called off, and there is no meeting for a bot to join.
  let call = await bringUp(ways[1]!);
  const button = (name: string) => call.getByRole('button', { name });
  await expect(call.getByText('Prepwon records your microphone and what your computer plays.')).toBeVisible();
  await expect(button('Send Meeting Bot')).toBeHidden();
  await shot(call, 'app-asks');
  const closed = call.waitForEvent('close');
  await button('Cancel').click().catch(() => {});
  await closed;

  call = await bringUp(ways[0]!);
  await expect(call.getByText('what your computer plays')).toBeHidden();
  await call.getByRole('radio', { name: /Dana Ortiz/ }).check();
  await shot(call, 'room-picked');
  await button('Record On This Computer').click();
  await expect(call.getByRole('heading', { name: 'Ask Before You Record' })).toBeVisible();
  await expect(call.getByText('Prepwon also posts a note in the meeting chat')).toBeHidden();
  await shot(call, 'room-ask-first');
  expect(await started()).toEqual([]);
  await button('Dana Said Yes').click();
  await expect(call.getByRole('status')).toHaveText('Recording');
  expect(await started()).toEqual(['sound-1 token-bk1']);
  await button('Shrink').click();

  // Left running, it opens by itself and asks. Nothing stops until the rep says so.
  const later = (minutes: number) => app.evaluate((_, m) => {
    const now = Date.now;
    Date.now = () => now() + m * 60_000;
  }, minutes);
  await later(11);
  await expect(call.getByRole('heading', { name: 'Still Recording?' })).toBeVisible();
  await expect(call.getByText('Nobody has said anything for 10 minutes.')).toBeVisible();
  await expect(button('End Recording')).toHaveCount(1);
  await expect(button('End Recording')).toBeInViewport({ ratio: 1 });
  await shot(call, 'room-still');
  await button('Keep Recording').click();
  await expect(call.getByRole('heading', { name: 'Still Recording?' })).toBeHidden();
  await expect(call.getByRole('status')).toHaveText('Recording');
  await later(11);
  await expect(call.getByRole('heading', { name: 'Still Recording?' })).toBeVisible();
  await button('End Recording').click();
  await expect(call.getByRole('heading', { name: 'Your Notes Are Ready' })).toBeVisible();
  expect(await app.evaluate(() => (globalThis as Seen).recall.stopped)).toEqual(['sound-1']);
});

test('quits during a recording even when news of the call arrives half way', async () => {
  const { app, page } = await start();
  await signUp(page, 'desktop-quit@agency.example', 'Quit Agency');
  await seedBooking('Quit Agency');
  await moveCall('Quit Agency', 1);
  await expect.poll(() => app.evaluate(() => Boolean((globalThis as Seen).recall))).toBe(true);
  const opening = app.waitForEvent('window');
  await press(app, 'Record A Conversation In Person');
  const call = await opening;
  await call.getByRole('radio', { name: /Dana Ortiz/ }).check();
  await call.getByRole('button', { name: 'Record On This Computer' }).click();
  await call.getByRole('button', { name: 'Dana Said Yes' }).click();
  await expect(call.getByRole('status')).toHaveText('Recording');

  const gone = ended(app);
  await app.evaluate(({ app: a, BrowserWindow }) => {
    const seen = globalThis as Seen;
    seen.reply = 2;
    BrowserWindow.getAllWindows().find((w) => w.isAlwaysOnTop())!.on('closed', () => seen.recall.network('disconnected'));
    setTimeout(() => a.quit(), 0);
  });
  await gone;
  open = null;
});
