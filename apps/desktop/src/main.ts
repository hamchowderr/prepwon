import { join } from 'node:path';

import { app, BrowserWindow, dialog, Menu, nativeImage, net, session, shell, Tray } from 'electron';

import { callsWatching, recordMyself, watchCalls } from './call-window.ts';
import { type Going, isAppPage, leaving, newWindow } from './links.ts';
import { type MenuActions, type NextCall, trayMenu } from './menu.ts';
import { isQuitting } from './quit.ts';
import { isWatching, watch } from './settings.ts';
import { HIDDEN, openSetup, save, settings } from './setup-window.ts';

/** The web app this window shows. Only a copy run from source can be pointed elsewhere. */
const APP = (!app.isPackaged && process.env.PREPWON_APP_URL) || 'https://app.prepwon.com';
const ASSETS = join(import.meta.dirname, '../assets');
const NEXT_CALL_EVERY_MS = 5 * 60 * 1000;

let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let offered = false;

const showSetup = () =>
  openSetup(() => {
    watchCalls(APP, openWindow);
    openWindow();
    void refresh();
  });

function go(going: Going) {
  if (going.to === 'setup') showSetup();
  if (going.to === 'browser') void shell.openExternal(going.url);
  if (going.to === 'connect') {
    void shell.openExternal(going.url);
    if (win)
      void dialog.showMessageBox(win, {
        type: 'info',
        message: 'Finish Connecting In Your Browser',
        detail: 'This page is now open in your browser. Sign in there with the same work email and press Connect. It shows here once it is done.',
        buttons: ['OK'],
      });
  }
}

function openWindow(path?: string) {
  if (!win) {
    win = new BrowserWindow({
      width: 1440,
      height: 900,
      minWidth: 400,
      minHeight: 500,
      title: 'Prepwon',
      icon: join(ASSETS, 'icon.png'),
      backgroundColor: '#14151f',
      autoHideMenuBar: true,
      // The page is a website: it gets nothing of the computer, only what a browser tab has.
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false },
    });
    const page = win.webContents;
    page.setWindowOpenHandler(({ url }) => {
      const going = newWindow(url, APP);
      if (going.to === 'window') void win?.loadURL(url);
      else go(going);
      return { action: 'deny' };
    });
    const leave = (event: Electron.Event, url: string) => {
      const going = leaving(url, page.getURL(), APP);
      if (going.to === 'window') return;
      event.preventDefault();
      go(going);
    };
    page.on('will-navigate', (event) => leave(event, event.url));
    page.on('will-redirect', (event) => {
      if (event.isMainFrame) leave(event, event.url);
    });
    page.on('did-fail-load', (_event, code, _why, _url, isMainFrame) => {
      // -3: replaced by another page before it loaded.
      if (isMainFrame && code !== -3) void win?.loadFile(join(ASSETS, 'offline.html'), { query: { app: APP } });
    });
    page.on('did-navigate', () => void refresh());
    win.on('close', (event) => {
      if (isQuitting()) return;
      event.preventDefault();
      win?.hide();
    });
    win.on('closed', () => (win = null));
    // A mouse's Back button.
    win.on('app-command', (_event, command) => {
      if (command === 'browser-backward' && page.navigationHistory.canGoBack()) page.navigationHistory.goBack();
    });
    void win.loadURL(new URL(path ?? '/app', APP).href);
  } else if (path) void win.loadURL(new URL(path, APP).href);
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

/** Undefined when signed out, offline or with no company yet. */
async function nextCall(): Promise<NextCall | null | undefined> {
  try {
    const res = await net.fetch(new URL('/api/next-call', APP).href, { credentials: 'include' });
    return res.ok ? ((await res.json()) as { call: NextCall | null }).call : undefined;
  } catch {
    return undefined;
  }
}

async function refresh() {
  const call = await nextCall();
  const { done } = settings();
  const actions: MenuActions = {
    open: openWindow,
    join: (url) => void shell.openExternal(url),
    setup: showSetup,
    watch: (on) => {
      save(watch(settings(), on));
      callsWatching();
      void refresh();
    },
    record: recordMyself,
    quit: () => app.quit(),
  };
  tray?.setContextMenu(Menu.buildFromTemplate(trayMenu(call, done ? isWatching(settings()) : undefined, actions)));
  // Signed in with a company: the first time on this computer, setup opens by itself.
  if (call === undefined || offered || !win?.isVisible() || done) return;
  offered = true;
  showSetup();
}

/** What the page may ask Windows for: the microphone (practice calls), and copying text. */
function limitPermissions() {
  const allowed = (permission: string, url: string, media?: readonly string[]) =>
    isAppPage(url, APP) && (permission === 'clipboard-sanitized-write' || (permission === 'media' && !media?.includes('video')));
  session.defaultSession.setPermissionRequestHandler((_page, permission, answer, details) =>
    answer(allowed(permission, details.requestingUrl, 'mediaTypes' in details ? details.mediaTypes : undefined)),
  );
  session.defaultSession.setPermissionCheckHandler((_page, permission, origin, details) => allowed(permission, origin, details.mediaType ? [details.mediaType] : undefined));
}

/** Hidden until Alt is pressed; its keys work all the time. */
function windowMenu() {
  const back = () => win?.webContents.navigationHistory.goBack();
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: 'File', submenu: [{ role: 'close', label: 'Close Window' }, { label: 'Quit Prepwon', accelerator: 'CmdOrCtrl+Q', click: () => app.quit() }] },
      { role: 'editMenu' },
      {
        label: 'View',
        submenu: [{ label: 'Back', accelerator: 'Alt+Left', click: back }, { role: 'reload' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }],
      },
    ]),
  );
}

// One copy at a time: opening Prepwon again shows the window already there.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.setAppUserModelId('com.prepwon.desktop');
  app.on('second-instance', () => openWindow());
  // Closing the window leaves the menu by the clock.
  app.on('window-all-closed', () => {});
  void app.whenReady().then(() => {
    limitPermissions();
    windowMenu();
    tray = new Tray(nativeImage.createFromPath(join(ASSETS, 'tray.png')));
    tray.setToolTip('Prepwon');
    tray.on('click', () => tray?.popUpContextMenu());
    if (process.argv.includes(HIDDEN)) void refresh();
    else openWindow();
    if (settings().done) watchCalls(APP, openWindow);
    setInterval(() => void refresh(), NEXT_CALL_EVERY_MS);
  });
}
