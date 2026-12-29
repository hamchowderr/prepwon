import { app, dialog } from 'electron';

interface Unfinished {
  what(): 'recording' | 'saving' | null;
  /** Ends the recording, the way the rep's own press does. */
  end(): Promise<void>;
}

let work: Unfinished | null = null;
let quitting = false;
/** The rep wants to quit as soon as everything is saved. */
let waiting = false;
let asking = false;

export const isQuitting = () => quitting;
export const guardQuit = (unfinished: Unfinished) => void (work = unfinished);

/** Something may have finished. */
export function quitWhenSaved() {
  if (waiting && !work?.what()) app.quit();
}

async function ask(what: 'recording' | 'saving') {
  if (asking) return;
  asking = true;
  const recording = what === 'recording';
  const { response } = await dialog.showMessageBox({
    type: 'warning',
    title: 'Prepwon',
    message: recording ? 'This Call Is Being Recorded' : 'Your Recording Is Still Saving',
    detail: recording ? 'Quitting ends the recording. Prepwon saves it first, then closes.' : 'If you quit now, some of it may be lost.',
    buttons: recording ? ['Keep Recording', 'End Recording And Quit'] : ['Keep Prepwon Open', "Quit When It's Saved", 'Quit Now'],
    defaultId: recording ? 0 : 1,
    cancelId: 0,
    noLink: true,
  });
  asking = false;
  waiting = response > 0;
  if (response === 2) {
    quitting = true;
    return app.quit();
  }
  if (response === 1 && work?.what() === 'recording') await work.end();
  quitWhenSaved();
}

app.on('before-quit', (event) => {
  const what = quitting ? null : work?.what();
  if (!what) {
    quitting = true;
    return;
  }
  event.preventDefault();
  void ask(what);
});
