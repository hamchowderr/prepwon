import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { readSettings, saveSettings } from '../src/settings.ts';

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), 'prepwon-settings-'))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const NEW = { done: false, apps: { meet: false, zoom: false, teams: false }, switches: { openAtStart: true, remindToAsk: true, chatNote: true, hideQuestions: true } };

it('starts with no app allowed and every switch on', () => {
  expect(readSettings(join(folder, 'settings.json'))).toEqual(NEW);
});

it('reads back what was saved, and leaves nothing else behind', () => {
  const file = join(folder, 'new', 'settings.json');
  const chosen = { done: true, apps: { ...NEW.apps, zoom: true }, switches: { ...NEW.switches, chatNote: false } };
  saveSettings(file, NEW);
  saveSettings(file, chosen);
  expect(readSettings(file)).toEqual(chosen);
  expect(readdirSync(join(folder, 'new'))).toEqual(['settings.json']);
});

it.each(['', '{"done":tr', 'null', '[]', '{"done":"yes","apps":{"meet":1},"switches":null}'])('takes the damaged file %j for a computer never set up', (text) => {
  const file = join(folder, 'settings.json');
  writeFileSync(file, text);
  expect(readSettings(file)).toEqual(NEW);
});
