import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Recall, startRecall } from '../src/recall.ts';
import type { Settings } from '../src/settings.ts';
import { cannotHide, createSetup } from '../src/setup.ts';
import { fakeSdk } from './fake-sdk.ts';

const NEW: Settings = { done: false, apps: { meet: false, zoom: false, teams: false }, switches: { openAtStart: true, remindToAsk: true, chatNote: true, hideQuestions: true } };

let saved: Settings;
let fake: ReturnType<typeof fakeSdk>;
const confirm = vi.fn(async (_ask: { message: string }) => true);
const openAtStart = vi.fn();
const changed = vi.fn();

function open(recall: Promise<Recall | null> = startRecall(fake.sdk, { changed }, [], 50), mac = false) {
  return createSetup({ recall, settings: () => saved, save: (s) => void (saved = s), microphoneBlocked: () => false, cannotHide: null, mac, confirm, openAtStart, changed });
}

beforeEach(() => {
  vi.clearAllMocks();
  confirm.mockResolvedValue(true);
  saved = NEW;
  fake = fakeSdk();
});

describe('allowing a meeting app', () => {
  it('warns that it may restart, then sets it up', async () => {
    const setup = open();
    const pressed = setup.pressApp('zoom');
    expect(setup.view().apps.zoom).toEqual({ allowed: false, busy: true, problem: null });
    await setup.pressApp('zoom'); // a second press while it is being set up
    await pressed;
    expect(confirm).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message: 'Zoom May Close And Reopen' }));
    expect(fake.requests).toEqual(['zoom-raw-media']);
    expect(setup.view().apps).toEqual({ meet: { allowed: false, busy: false, problem: null }, zoom: { allowed: true, busy: false, problem: null }, teams: { allowed: false, busy: false, problem: null } });
  });

  it('allows all three, each by its own permission', async () => {
    const setup = open();
    await Promise.all([setup.pressApp('meet'), setup.pressApp('zoom'), setup.pressApp('teams')]);
    expect([...fake.requests].sort()).toEqual(['browser-automation', 'teams-automation', 'zoom-raw-media']);
    expect(saved.apps).toEqual({ meet: true, zoom: true, teams: true });
  });

  it('touches nothing when the rep would rather wait', async () => {
    confirm.mockResolvedValue(false);
    const setup = open();
    await setup.pressApp('meet');
    expect(fake.requests).toEqual([]);
    expect(setup.view().apps.meet).toEqual({ allowed: false, busy: false, problem: null });
  });

  it("won't start while a meeting is open, not even one opened during the warning", async () => {
    const setup = open();
    fake.meeting('w1', true);
    await setup.pressApp('zoom');
    expect(confirm).not.toHaveBeenCalled();
    expect(setup.view().apps.zoom.problem).toBe("You're in a call. Allow this after it ends.");

    fake.meeting('w1', false);
    confirm.mockImplementation(async () => {
      fake.meeting('w2', true);
      return true;
    });
    await setup.pressApp('zoom');
    expect(fake.requests).toEqual([]);
    expect(setup.view().apps.zoom).toEqual({ allowed: false, busy: false, problem: "You're in a call. Allow this after it ends." });

    fake.meeting('w2', false);
    confirm.mockResolvedValue(true);
    await setup.pressApp('zoom');
    expect(setup.view().apps.zoom).toEqual({ allowed: true, busy: false, problem: null });
  });

  it('forgets the meetings of a Recall that stopped', async () => {
    const setup = open();
    fake.meeting('w1', true);
    fake.exit();
    await setup.pressApp('teams');
    expect(saved.apps.teams).toBe(true);
  });

  it.each([
    ['not_installed', 'Install the Zoom app, then press Allow again.'],
    ['error', "That didn't work. Try again."],
    ['denied', "That didn't work. Try again."],
    ['silent', "That didn't work. Try again."],
    ['throws', "That didn't work. Try again."],
  ])('says what to do when Recall answers %s', async (answer, problem) => {
    fake.answers['zoom-raw-media'] = answer;
    const setup = open();
    await setup.pressApp('zoom');
    expect(setup.view().apps.zoom).toEqual({ allowed: false, busy: false, problem });
  });

  it('names the browsers that work on this computer', async () => {
    fake.answers['browser-automation'] = 'not_installed';
    const windows = open();
    expect(windows.view().browsers).toBe('Chrome or Edge');
    await windows.pressApp('meet');
    expect(windows.view().apps.meet.problem).toBe('Make Chrome or Edge your default browser, then press Allow again.');
    const mac = open(undefined, true);
    expect(mac.view().browsers).toBe('Chrome, Arc, Brave, Comet or Dia');
    await mac.pressApp('meet');
    expect(mac.view().apps.meet.problem).toBe('Make Chrome, Arc, Brave, Comet or Dia your default browser, then press Allow again.');
  });

  it('says where to change a no given to a Mac, which never asks again', async () => {
    fake.answers['teams-automation'] = 'denied';
    const setup = open(undefined, true);
    await setup.pressApp('teams');
    expect(setup.view().apps.teams.problem).toContain('open Privacy & Security, then Automation');
  });

  it('says so where Recall cannot run, and setup can still be finished', async () => {
    const setup = open(Promise.resolve(null));
    await setup.pressApp('meet');
    expect(setup.view().apps.meet.problem).toBe("Prepwon can't record calls on this computer.");
    setup.finish();
    expect(saved.done).toBe(true);
  });

  it('turns one off without asking Recall, and back on without a restart', async () => {
    const setup = open();
    await setup.pressApp('meet');
    await setup.pressApp('meet');
    expect(saved.apps.meet).toBe(false);
    await setup.pressApp('meet');
    expect(saved.apps.meet).toBe(true);
    expect(confirm).toHaveBeenCalledOnce();
    expect(fake.requests).toHaveLength(1);
  });

  it('asks for one again when Recall says it is no longer set up', async () => {
    saved = { ...NEW, done: true, apps: { ...NEW.apps, zoom: true } };
    const setup = open();
    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
    expect(setup.view().apps.zoom.allowed).toBe(true);
    fake.status('zoom-raw-media', 'not_requested');
    expect(setup.view().apps.zoom.allowed).toBe(false);
  });
});

describe('the switches', () => {
  it('changes nothing on the computer until setup is finished', () => {
    const setup = open();
    setup.pressSwitch('openAtStart');
    setup.pressSwitch('openAtStart');
    expect(openAtStart).not.toHaveBeenCalled();
    setup.finish();
    expect(openAtStart).toHaveBeenCalledExactlyOnceWith(true);
    expect(setup.view().first).toBe(false);
    setup.pressSwitch('openAtStart');
    expect(openAtStart).toHaveBeenLastCalledWith(false);
  });

  it('saves each one by itself', () => {
    const setup = open();
    setup.pressSwitch('chatNote');
    expect(saved.switches).toEqual({ ...NEW.switches, chatNote: false });
    setup.pressSwitch('hideQuestions');
    setup.pressSwitch('remindToAsk');
    expect(saved.switches).toEqual({ openAtStart: true, remindToAsk: false, chatNote: false, hideQuestions: false });
    expect(openAtStart).not.toHaveBeenCalled();
  });
});

describe('hiding the questions from a shared screen', () => {
  it('works from Windows 10 version 2004 on', () => {
    expect(['10.0.17134', '10.0.18363'].map((r) => cannotHide('win32', r))).toEqual(['box', 'box']);
    expect(['10.0.19041', '10.0.26100'].map((r) => cannotHide('win32', r))).toEqual([null, null]);
  });

  it('never promises it on a Mac', () => {
    expect(['22.0.0', '26.3.0'].map((r) => cannotHide('darwin', r))).toEqual(['seen', 'seen']);
    expect(cannotHide('linux', '6.8.0')).toBeNull();
  });
});
