import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename, dirname, join } from 'node:path';

import { _electron, expect, test } from '@playwright/test';

/** Made by `npm run dist` as versions 0.0.1 and 0.0.2, in these folders. */
const [OLD, NEW] = ['dist/old', 'dist/new'].map((folder) => join(import.meta.dirname, '..', folder)) as [string, string];
const SETUP = 'Prepwon-Setup.exe';
const RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const UNINSTALL = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*';

const powershell = (command: string) => execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8' }).trim();
/** What Windows' own list of installed apps says. */
const listed = () => {
  const found = powershell(`Get-ItemProperty '${UNINSTALL}' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Prepwon*' } | Select-Object DisplayVersion, Publisher, DisplayIcon, QuietUninstallString | ConvertTo-Json -Compress`);
  return found ? (JSON.parse(found) as { DisplayVersion: string; Publisher: string; DisplayIcon: string; QuietUninstallString: string }) : null;
};
/** The programs running from the folder Prepwon is installed in. */
const running = (folder: string) => powershell(`Get-CimInstance Win32_Process | Where-Object { $_.Path -and $_.Path.StartsWith('${folder}\\') } | ForEach-Object { Split-Path $_.Path -Leaf }`).split(/\s+/);
const opensAtStart = () => {
  try {
    return execFileSync('reg', ['query', RUN, '/v', 'com.prepwon.desktop'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
};

type Seen = typeof globalThis & { menu?: Electron.Menu };

test('installs, moves to a new version by itself, and leaves nothing behind when removed', async () => {
  test.skip(process.platform !== 'win32', 'Windows only');
  test.setTimeout(300_000);
  execFileSync(join(OLD, SETUP), ['/S']);
  expect(listed()).toMatchObject({ DisplayVersion: '0.0.1', Publisher: 'Otaku Solutions' });
  const program = listed()!.DisplayIcon.replace(/,\d+$/, '');
  const folder = dirname(program);
  expect(existsSync(program)).toBe(true);

  // Updates come from this computer. The answer waits until the test can see the menu.
  let answer = () => {};
  const watching = new Promise<void>((go) => (answer = go));
  const asked: string[] = [];
  const site = createServer(async (req, res) => {
    const file = basename(new URL(req.url!, 'http://x').pathname);
    asked.push(file);
    await watching;
    if (!existsSync(join(NEW, file))) return void res.writeHead(404).end();
    createReadStream(join(NEW, file)).pipe(res);
  });
  await new Promise<void>((ready) => site.listen(0, '127.0.0.1', ready));
  writeFileSync(join(folder, 'resources/app-update.yml'), `provider: generic\nurl: http://127.0.0.1:${(site.address() as AddressInfo).port}\nupdaterCacheDirName: prepwon-updater\n`);
  const downloads = join(process.env.LOCALAPPDATA!, 'prepwon-updater');
  // Set up already, so Recall's program starts with the app.
  const data = join(process.env.APPDATA!, 'Prepwon');
  mkdirSync(data, { recursive: true });
  writeFileSync(join(data, 'settings.json'), '{"done":true}');

  try {
    // The installed app opens the live site. Tests stay off it.
    const app = await _electron.launch({ executablePath: program, args: ['--host-resolver-rules=MAP *.prepwon.com ~NOTFOUND'] });
    await (await app.firstWindow()).waitForLoadState();
    expect(await app.evaluate(({ app: a }) => [a.isPackaged, a.getVersion()])).toEqual([true, '0.0.1']);
    await expect.poll(() => running(folder), { timeout: 60_000 }).toEqual(expect.arrayContaining([expect.stringMatching(/^(desktop-sdk|agent-windows)\.exe$/)]));
    await app.evaluate(({ app: a, Tray }) => {
      a.setLoginItemSettings({ openAtLogin: true, args: ['--hidden'] });
      const set = Tray.prototype.setContextMenu;
      Tray.prototype.setContextMenu = function (menu) {
        (globalThis as Seen).menu = menu ?? undefined;
        return set.call(this, menu);
      };
    });
    expect(opensAtStart()).toContain(program);
    answer();
    const offered = () => app.evaluate(() => (globalThis as Seen).menu?.items.some((i) => i.label === 'Restart To Update') ?? false);
    await expect.poll(offered, { timeout: 60_000 }).toBe(true);
    expect(asked).toContain(SETUP);
    expect(existsSync(downloads)).toBe(true);
    const closed = app.waitForEvent('close');
    await app.evaluate(() => (globalThis as Seen).menu!.items.find((i) => i.label === 'Restart To Update')!.click()).catch(() => {});
    await closed.catch(async (error) => {
      // TEMPORARY: what holds it up.
      const late = <T>(p: Promise<T>) => Promise.race([p, new Promise<string>((r) => setTimeout(() => r('no answer'), 5000))]).catch(String);
      console.log('RUNNING', powershell(`Get-CimInstance Win32_Process | Where-Object { $_.Path -and ($_.Path.StartsWith('${folder}\\') -or $_.Name -like '*Prepwon*' -or $_.Name -like '*installer*') } | Select-Object ProcessId, ParentProcessId, Name, CommandLine | ConvertTo-Json -Compress`));
      console.log('LISTED', JSON.stringify(listed()), 'EXIT', app.process().exitCode);
      console.log('INSIDE', JSON.stringify(await late(app.evaluate(({ BrowserWindow }) => ({ windows: BrowserWindow.getAllWindows().map((w) => [w.isVisible(), w.isDestroyed(), w.webContents.getURL(), w.webContents.isLoading(), w.webContents.isCrashed()]), up: process.uptime() })))));
      throw error;
    });
    await expect.poll(() => listed()?.DisplayVersion, { timeout: 120_000 }).toBe('0.0.2');
    // It comes back by itself, and still opens with Windows.
    await expect.poll(() => running(folder), { timeout: 60_000 }).toContain(basename(program));
    expect(opensAtStart()).toContain(program);
  } finally {
    answer();
    site.closeAllConnections();
    site.close();
  }

  powershell(`Get-CimInstance Win32_Process | Where-Object { $_.Path -and $_.Path.StartsWith('${folder}\\') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`);
  powershell(`& ${listed()!.QuietUninstallString}`);
  await expect.poll(() => [listed(), existsSync(program), opensAtStart(), existsSync(downloads)], { timeout: 60_000 }).toEqual([null, false, null, false]);
  rmSync(data, { recursive: true, force: true });
});
