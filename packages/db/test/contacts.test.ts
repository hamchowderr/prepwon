import { join } from 'node:path';

import { draftFor, type FoundContact, writeToday } from '@prepwon/domain';
import { afterEach, describe, expect, it } from 'vitest';

import { type ControlDb, contactStore, foundContacts, MAX_CONTACTS, openControlDb } from '../src/index.ts';
import { tempDir } from './helpers.ts';

const opened: ControlDb[] = [];
afterEach(() => {
  for (const c of opened.splice(0)) c.close();
});

async function stores() {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, 'control.db')}`, dataDir: join(dir, 'orgs') });
  opened.push(control);
  await control.migrate();
  const db = await control.openOrgDb((await control.createOrg({ name: 'Acme' })).id);
  const clock = { at: new Date('2026-12-01T12:00:00Z') };
  return { db, clock, mine: contactStore(db, 'me', () => clock.at), theirs: contactStore(db, 'mate', () => clock.at) };
}
const person = (name: string, email?: string, phone?: string): FoundContact => ({ name, emails: email ? [email] : [], phones: phone ? [phone] : [], link: null });

describe('contactStore', () => {
  it('adds a file once, however often it is added, and keeps the marks', async () => {
    const { mine } = await stores();
    const file = [person('Dana Ortiz', 'dana@ridge.example'), person('Lee Park', 'lee@park.example')];
    expect(await mine.add(file)).toEqual({ added: 2, already: 0 });
    const [dana] = await mine.list();
    await mine.sort(dana!.id, 'know');
    expect(await mine.add([person('Dana Ortiz', 'dana@ridge.example', '555 010 1234'), file[1]!])).toEqual({ added: 0, already: 2 });
    expect(await mine.list()).toMatchObject([{ name: 'Dana Ortiz', phone: '555 010 1234', closeness: 'know' }, { name: 'Lee Park', closeness: null }]);
  });

  it("shows and changes a member's own people only", async () => {
    const { mine, theirs } = await stores();
    await mine.add([person('Dana Ortiz')], 'close');
    const { id } = (await mine.list())[0]!;
    expect(await theirs.list()).toEqual([]);
    expect(await theirs.wrote(id, 'first')).toBe(false);
    expect(await theirs.sort(id, 'know')).toBe(false);
    expect(await theirs.undo(id)).toBe(false);
    expect(await theirs.remove(id)).toBe(false);
    expect(await mine.list()).toMatchObject([{ closeness: 'close', writtenAt: null }]);
    expect(await mine.remove(id)).toBe(true);
    expect(await mine.list()).toEqual([]);
  });

  it('gives no follow-up to someone who replied, and counts a second press once', async () => {
    const { mine, clock } = await stores();
    await mine.add([person('Dana Ortiz'), person('Lee Park')], 'close');
    const [dana, lee] = await mine.list();
    expect(await mine.replied(dana!.id)).toBe(false);
    for (const c of [dana!, lee!]) expect(await mine.wrote(c.id, 'first')).toBe(true);
    expect(await mine.wrote(dana!.id, 'first')).toBe(false);
    expect(await mine.replied(dana!.id)).toBe(true);
    clock.at = new Date('2026-12-12T12:00:00Z');
    expect(writeToday(await mine.list(), clock.at).next.map((c) => c.name)).toEqual(['Lee Park']);
    expect(await mine.wrote(dana!.id, 'follow')).toBe(false);
    expect(await mine.wrote(lee!.id, 'follow')).toBe(true);
    expect(writeToday(await mine.list(), clock.at).next).toEqual([]);
  });

  it('takes back one mark at a time', async () => {
    const { mine } = await stores();
    await mine.add([person('Dana Ortiz')], 'close');
    const { id } = (await mine.list())[0]!;
    await mine.wrote(id, 'first');
    await mine.wrote(id, 'follow');
    await mine.replied(id);
    const marks = async () => {
      const c = (await mine.list())[0]!;
      return [c.writtenAt, c.followedUpAt, c.repliedAt].map(Boolean);
    };
    const seen = [await marks()];
    for (let i = 0; i < 3; i++) {
      await mine.undo(id);
      seen.push(await marks());
    }
    expect(seen).toEqual([[true, true, true], [true, true, false], [true, false, false], [false, false, false]]);
  });

  it("keeps a builder's own draft for one group, and goes back to Prepwon's when it is cleared", async () => {
    const { mine, theirs } = await stores();
    await mine.saveDraft('know', 'Hello [First Name]');
    const about = { what: 'a booking system', why: '', who: 'salons' };
    await mine.saveAbout(about);
    expect(await mine.messages()).toEqual({ about, drafts: { know: 'Hello [First Name]' } });
    expect((await theirs.messages()).drafts).toEqual({});
    await mine.saveDraft('close', draftFor('close', about).replaceAll('\n', '\r\n'));
    expect((await mine.messages()).drafts).toEqual({ know: 'Hello [First Name]' });
    await mine.saveDraft('know', ' ');
    expect((await mine.messages()).drafts).toEqual({});
  });

  it('refuses a list that would be too long, changing nothing', async () => {
    const { db, mine } = await stores();
    await db.execute({
      sql: "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?) INSERT INTO contacts (id, user_id, name, created_at) SELECT 'c' || i, 'me', 'Person ' || i, 'x' FROM n",
      args: [MAX_CONTACTS],
    });
    expect(await mine.add([person('One More')])).toBeNull();
    expect(await mine.add([person('Person 7')])).toEqual({ added: 0, already: 1 });
  });

  it('takes only LinkedIn addresses as links, and nobody without a name or an email', () => {
    const ok = (c: object) => foundContacts.safeParse([{ ...person('Dana'), ...c }]).success;
    expect(ok({ link: 'https://www.linkedin.com/in/dana' })).toBe(true);
    for (const link of ['javascript:alert(1)', 'https://notlinkedin.com/in/dana', 'http://linkedin.com/in/dana']) expect(ok({ link })).toBe(false);
    expect(ok({ name: ' ' })).toBe(false);
  });
});
