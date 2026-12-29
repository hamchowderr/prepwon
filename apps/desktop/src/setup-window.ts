import { release } from 'node:os';
import { join } from 'node:path';

import { app, BrowserWindow, dialog, ipcMain, shell, systemPreferences } from 'electron';

import { MEETING_APPS, readSettings, saveSettings, type Settings, SWITCHES } from './settings.ts';
import { cannotHide, createSetup } from './setup.ts';
import { sharedRecall } from './shared-recall.ts';

const ASSETS = join(import.meta.dirname, '../assets');
const microphoneSettings = () => (process.platform === 'darwin' ? 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone' : 'ms-settings:privacy-microphone');

/** Given to Prepwon when Windows opens it, so it starts without a window. A Mac passes nothing on, and says so itself. */
const HIDDEN = '--hidden';
export const startedByItself = () => process.argv.includes(HIDDEN) || (process.platform === 'darwin' && app.getLoginItemSettings().wasOpenedAtLogin);

const file = () => join(app.getPath('userData'), 'settings.json');
export const settings = () => readSettings(file());
export const save = (to: Settings) => saveSettings(file(), to);

const oneOf = <T extends string>(all: readonly T[], value: unknown): value is T => all.includes(value as T);

let win: BrowserWindow | null = null;
let setup: ReturnType<typeof createSetup> | null = null;

const send = () => {
  if (setup) win?.webContents.send('setup-changed', setup.view());
};

function start(finished: () => void) {
  const made = createSetup({
    recall: sharedRecall({ changed: send }),
    settings,
    save,
    microphoneBlocked: () => process.platform !== 'linux' && ['denied', 'restricted'].includes(systemPreferences.getMediaAccessStatus('microphone')),
    cannotHide: cannotHide(process.platform, release()),
    mac: process.platform === 'darwin',
    confirm: async (ask) => {
      if (!win) return false;
      const { response } = await dialog.showMessageBox(win, { type: 'warning', ...ask, buttons: ['Continue', 'Not Now'], defaultId: 0, cancelId: 1, noLink: true });
      return response === 0;
    },
    // A copy run from source is Electron itself, which has to be told what to open.
    openAtStart: (openAtLogin) => app.setLoginItemSettings({ openAtLogin, args: [...(app.isPackaged ? [] : [app.getAppPath()]), HIDDEN] }),
    changed: send,
  });
  ipcMain.handle('setup', (event, what: unknown, which: unknown) => {
    if (!win || event.sender !== win.webContents) return undefined;
    if (what === 'view') return made.view();
    if (what === 'app' && oneOf(MEETING_APPS, which)) return made.pressApp(which);
    if (what === 'switch' && oneOf(SWITCHES, which)) return made.pressSwitch(which);
    if (what === 'microphone') return shell.openExternal(microphoneSettings());
    if (what === 'finish') {
      made.finish();
      win.close();
      finished();
    }
    return undefined;
  });
  return made;
}

/** Opens the setup screen, which is also where its choices are changed later. */
export function openSetup(finished: () => void): void {
  setup ??= start(finished);
  if (!win) {
    win = new BrowserWindow({
      width: 1200,
      height: 820,
      minWidth: 400,
      minHeight: 500,
      title: 'Prepwon',
      icon: join(ASSETS, 'icon.png'),
      backgroundColor: '#14151f',
      autoHideMenuBar: true,
      webPreferences: { preload: join(import.meta.dirname, 'setup-preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    // Back from the computer's own settings: the microphone may be allowed now.
    win.on('focus', send);
    win.on('closed', () => (win = null));
    void win.loadFile(join(ASSETS, 'setup.html'));
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
