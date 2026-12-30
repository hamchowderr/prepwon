import { join } from 'node:path';

import type { BesideView, SoundSource } from '@prepwon/domain';
import { app, BrowserWindow, ipcMain, net, screen } from 'electron';

import { type CallView, createCalls } from './calls.ts';
import { followCall } from './live.ts';
import type { NextCall } from './menu.ts';
import { guardQuit, isQuitting, quitWhenSaved } from './quit.ts';
import { createSaves, isSaveState } from './saves.ts';
import { isWatching } from './settings.ts';
import { settings } from './setup-window.ts';
import { sharedRecall } from './shared-recall.ts';

const ASSETS = join(import.meta.dirname, '../assets');
const WIDTH = 392;
/** Shrunk to a bar with one question. */
const BAR_WIDTH = 560;
const GAP = 24;
const OFFLINE = "Prepwon can't connect. Check your internet and try again.";

let win: BrowserWindow | null = null;
let calls: ReturnType<typeof createCalls> | null = null;
let saves: ReturnType<typeof createSaves> | null = null;
/** The call whose questions show, and what they are. */
let following: { callId: string; stop: () => void; beside: BesideView | null; lost: boolean } | null = null;

/** What the page shows: the call, with its questions once there are any. Between calls, how the last recordings are doing. */
function shown() {
  const view = calls?.view();
  if (view) return { ...view, beside: following?.beside ?? null, lost: following?.lost ?? false };
  const over = saves?.view();
  return over ? { ...over, stage: 'saves' as const } : null;
}

function follow(callId: string | null, site: string) {
  if ((following?.callId ?? null) === callId) return;
  following?.stop();
  following = null;
  if (!callId) return;
  const made = { callId, beside: null as BesideView | null, lost: false, stop: () => {} };
  following = made;
  /** It hears when something new was said. While it can't, a silence proves nothing. */
  const hear = (news: Partial<typeof made>) => {
    if (following !== made) return;
    calls?.heard();
    Object.assign(made, news);
    draw(site);
  };
  made.stop = followCall((signal) => net.fetch(new URL(`/api/live/${encodeURIComponent(callId)}/stream`, site).href, { credentials: 'include', signal }), {
    value: (beside) => hear({ beside, lost: false }),
    lost: () => hear({ lost: true }),
  });
}

/** Picking a call lists other prospects, so that never shows in a shared screen. The questions show there only when the rep chose so. */
const hidden = (view: CallView | null) => !view?.live || settings().switches.hideQuestions;

let drawing = false;
let drawAgain = false;

/** Shows how things stand. On a Mac, news can arrive half way through a drawing: it is drawn after that one, so an older view never lands on a newer one. */
function draw(site: string) {
  drawAgain = true;
  if (drawing) return;
  drawing = true;
  try {
    while (drawAgain) {
      drawAgain = false;
      drawNow(site);
    }
  } finally {
    drawing = false;
  }
}

/** Small, over the meeting at the right, and never taking the keyboard from it. */
function drawNow(site: string) {
  // A window opened now would keep Prepwon running.
  if (isQuitting()) return;
  const view = calls?.view() ?? null;
  follow(view?.live ?? null, site);
  const page = shown();
  if (!page) return win?.destroy();
  if (win) {
    win.setContentProtection(hidden(view));
    return win.webContents.send('call-changed', page);
  }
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
    // On a Mac only a panel stays over a meeting that fills the screen.
    ...(process.platform === 'darwin' && { type: 'panel' }),
    webPreferences: { preload: join(import.meta.dirname, 'call-preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  win = made;
  if (process.platform === 'darwin') made.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  made.setContentProtection(hidden(view));
  made.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  made.webContents.on('will-navigate', (event) => event.preventDefault());
  // Alt+F4 closes it only by an answer, except when the app is quitting.
  made.on('close', (event) => {
    if (!isQuitting()) event.preventDefault();
  });
  made.on('closed', () => {
    if (win === made) win = null;
  });
  void made.loadFile(join(ASSETS, 'call.html')).catch(() => {});
}

/** As tall as what it shows, with its right edge kept in place and all of it on the screen. It comes up once that is known. */
function fit(content: number, bar: boolean) {
  if (!win) return;
  const now = win.getBounds();
  const { workArea } = screen.getDisplayMatching(now);
  const width = bar ? BAR_WIDTH : WIDTH;
  const height = Math.min(Math.ceil(content), workArea.height - 2 * GAP);
  const x = width === now.width ? now.x : Math.max(workArea.x, now.x + now.width - width);
  win.setBounds({ x, y: Math.min(now.y, workArea.y + workArea.height - GAP - height), width, height });
  if (!win.isVisible()) win.showInactive();
}

/** Watches for calls opening on this computer, and asks about each. `site` is the web app, and `open` shows one of its pages. */
export function watchCalls(site: string, open: (path: string) => void): void {
  if (calls) return;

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

  // Tests don't wait.
  const everyMs = app.isPackaged ? undefined : Number(process.env.PREPWON_CHECK_MS) || undefined;
  const kept = createSaves({
    file: join(app.getPath('userData'), 'recordings.json'),
    async check(id, giveUp) {
      const res = await send(`/api/recordings/${encodeURIComponent(id)}/check`, { giveUp });
      if (res.status === 404) return 'gone';
      const { state } = (await res.json()) as { state?: unknown };
      return res.ok && isSaveState(state) ? state : null;
    },
    changed() {
      draw(site);
      quitWhenSaved();
    },
    everyMs,
  });
  saves = kept;

  const made = createCalls({
    checkMs: everyMs,
    recall: sharedRecall({ opened: (m) => made.opened(m), closed: (id) => made.closed(id), ended: (id, why) => made.ended(id, why), online: (is) => made.online(is), joined: (id, who) => made.joined(id, who), noteFailed: (id) => made.noteFailed(id) }),
    async today() {
      const now = new Date();
      const day = (add: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + add).toISOString();
      const res = await net.fetch(new URL(`/api/calls-today?from=${day(0)}&to=${day(1)}`, site).href, { credentials: 'include' });
      return res.ok ? ((await res.json()) as { calls: NextCall[] }).calls : null;
    },
    async token(id, bookingId, { chatNote, source }) {
      const done = await ask('/api/recordings', { id, bookingId, chatNote, source }, 'The recording could not start. Try again.');
      return 'problem' in done ? done : { callId: String(done.answer.callId), uploadToken: String(done.answer.uploadToken) };
    },
    recordBy: (bookingId, by) => problem(`/api/calls/${encodeURIComponent(bookingId)}/record-by`, { by }, "That didn't work. Try again."),
    async name(id, who) {
      const done = await ask(`/api/recordings/${id}/name`, who, "That didn't save. Check the email and try again.");
      if ('problem' in done) return done;
      const bookingId = String(done.answer.bookingId);
      kept.named(id, who.name.trim(), bookingId);
      return { bookingId };
    },
    began: (recording) => kept.began(recording),
    over: (id) => kept.over(id),
    allowed: (meetingApp) => settings().apps[meetingApp],
    choices: () => settings().switches,
    watching: () => isWatching(settings()),
    changed: () => draw(site),
  });
  calls = made;
  guardQuit({ what: kept.unfinished, end: () => made.stop() });
  // What the last run left unsaved.
  if (kept.view()) draw(site);

  ipcMain.handle('call', (event, what: unknown, which: unknown) => {
    if (!win || event.sender !== win.webContents) return undefined;
    if (what === 'view') return shown();
    if ((what === 'height' || what === 'bar') && typeof which === 'number' && Number.isFinite(which)) return fit(which, what === 'bar');
    if (what === 'pick' && typeof which === 'string') return made.pick(which);
    if (what === 'record') return made.record();
    if (what === 'bot' || what === 'off') return made.leave(what);
    if (what === 'yes' || what === 'no') return made.answer(what === 'yes');
    if (what === 'late-yes' || what === 'late-no') return made.lateAnswer(what === 'late-yes');
    if (what === 'keep') return made.keep();
    if (what === 'again') return made.askAgain();
    if (what === 'start-again') return made.startAgain(typeof which === 'string' ? which : undefined);
    if (what === 'done') return made.done();
    if (what === 'close-saves') return kept.close();
    if (what === 'read' && typeof which === 'string') {
      open(`/app/report/${encodeURIComponent(which)}`);
      return kept.close();
    }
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

/** No call is open, being recorded, saving or shown. */
export const nothingGoing = () => !calls || (calls.quiet() && !shown() && !saves?.unfinished());

/** The rep pressed Stop Watching, or Watch Again. */
export const callsWatching = () => calls?.watchingChanged();

/** The rep starts one Recall can't notice, from the menu by the clock. */
export const recordMyself = (source: SoundSource) => void calls?.startMyself(source);
