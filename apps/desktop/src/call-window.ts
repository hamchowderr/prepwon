import { join } from 'node:path';

import { app, BrowserWindow, ipcMain, net, screen } from 'electron';

import { createCalls } from './calls.ts';
import type { NextCall } from './menu.ts';
import { isWatching } from './settings.ts';
import { settings } from './setup-window.ts';
import { sharedRecall } from './shared-recall.ts';

const ASSETS = join(import.meta.dirname, '../assets');
const WIDTH = 392;
const GAP = 24;
const OFFLINE = "Prepwon can't connect. Check your internet and try again.";

let win: BrowserWindow | null = null;
let calls: ReturnType<typeof createCalls> | null = null;

/** Small, over the meeting at the right, and never taking the keyboard from it. */
function draw() {
  const view = calls?.view();
  if (!view) return win?.destroy();
  if (win) return win.webContents.send('call-changed', view);
  const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const made = new BrowserWindow({
    width: WIDTH,
    height: 320,
    x: workArea.x + workArea.width - WIDTH - GAP,
    y: workArea.y + GAP,
    title: 'Prepwon',
    icon: join(ASSETS, 'icon.png'),
    backgroundColor: '#12131f',
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: { preload: join(import.meta.dirname, 'call-preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  win = made;
  // It names other prospects, so it stays out of a shared screen.
  made.setContentProtection(true);
  made.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  made.webContents.on('will-navigate', (event) => event.preventDefault());
  // Alt+F4 closes it only by an answer, except when the app is quitting.
  made.on('close', (event) => {
    if (!quitting) event.preventDefault();
  });
  made.on('closed', () => {
    if (win === made) win = null;
  });
  void made.loadFile(join(ASSETS, 'call.html')).catch(() => {});
}

let quitting = false;

/** As tall as what it shows. It comes up once that is known. */
function fit(height: number) {
  if (!win) return;
  const { workArea } = screen.getDisplayMatching(win.getBounds());
  const [x, y] = win.getPosition() as [number, number];
  win.setBounds({ x, y, width: WIDTH, height: Math.min(Math.ceil(height), workArea.y + workArea.height - y - GAP) });
  if (!win.isVisible()) win.showInactive();
}

/** Watches for calls opening on this computer, and asks about each. `site` is the web app. */
export function watchCalls(site: string): void {
  if (calls) return;
  app.on('before-quit', () => (quitting = true));

  const send = (path: string, body: unknown) =>
    net.fetch(new URL(path, site).href, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  /** The answer, or what to tell the rep. */
  async function ask(path: string, body: unknown, failed: string): Promise<{ answer: Record<string, unknown> } | { problem: string }> {
    const res = await send(path, body).catch(() => null);
    if (!res) return { problem: OFFLINE };
    const answer = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return res.ok ? { answer } : { problem: typeof answer.message === 'string' ? answer.message : failed };
  }
  const problem = async (path: string, body: unknown, failed: string) => {
    const done = await ask(path, body, failed);
    return 'problem' in done ? done.problem : null;
  };

  const made = createCalls({
    recall: sharedRecall({ opened: (m) => made.opened(m), closed: (id) => made.closed(id), ended: (id) => made.ended(id), joined: (id, who) => made.joined(id, who), noteFailed: (id) => made.noteFailed(id) }),
    async today() {
      const now = new Date();
      const day = (add: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + add).toISOString();
      const res = await net.fetch(new URL(`/api/calls-today?from=${day(0)}&to=${day(1)}`, site).href, { credentials: 'include' });
      return res.ok ? ((await res.json()) as { calls: NextCall[] }).calls : null;
    },
    async token(id, bookingId, chatNote) {
      const done = await ask('/api/recordings', { id, bookingId, chatNote }, 'The recording could not start. Try again.');
      return 'problem' in done ? done : { uploadToken: String(done.answer.uploadToken) };
    },
    recordBy: (bookingId, by) => problem(`/api/calls/${encodeURIComponent(bookingId)}/record-by`, { by }, "That didn't work. Try again."),
    name: (id, who) => problem(`/api/recordings/${id}/name`, who, "That didn't save. Check the email and try again."),
    allowed: (meetingApp) => settings().apps[meetingApp],
    choices: () => settings().switches,
    watching: () => isWatching(settings()),
    changed: draw,
  });
  calls = made;

  ipcMain.handle('call', (event, what: unknown, which: unknown) => {
    if (!win || event.sender !== win.webContents) return undefined;
    if (what === 'view') return made.view();
    if (what === 'height' && typeof which === 'number' && Number.isFinite(which)) return fit(which);
    if (what === 'pick' && typeof which === 'string') return made.pick(which);
    if (what === 'record') return made.record();
    if (what === 'bot' || what === 'off') return made.leave(what);
    if (what === 'yes' || what === 'no') return made.answer(what === 'yes');
    if (what === 'late-yes' || what === 'late-no') return made.lateAnswer(what === 'late-yes');
    if (what === 'again') return made.askAgain();
    if (what === 'done') return made.done();
    if (what === 'not-sales') return made.notSales();
    if (what === 'stop') return made.stop();
    if (what === 'later') return made.name(null);
    if (what === 'name' && typeof which === 'object' && which !== null) {
      const { name, email } = which as Record<string, unknown>;
      if (typeof name === 'string' && typeof email === 'string') return made.name({ name, email });
    }
    return undefined;
  });
}

/** The rep pressed Stop Watching, or Watch Again. */
export const callsWatching = () => calls?.watchingChanged();
