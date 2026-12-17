import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { bookingHookStore, type ControlDb, openControlDb } from '../src/index.ts';
import { tempDir } from './helpers.ts';

const opened: ControlDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

async function store() {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, 'control.db')}`, dataDir: join(dir, 'orgs') });
  opened.push(control);
  await control.migrate();
  const org = await control.createOrg({ name: 'Acme Automation' });
  return bookingHookStore(await control.openOrgDb(org.id));
}

describe('booking hook store', () => {
  it('keeps the signing secret across mapping saves until it is replaced or cleared', async () => {
    const hooks = await store();
    expect(await hooks.get()).toBeNull();
    await hooks.save('calcom', {}, 'whsec_one');
    await hooks.save('calcom', { website: 'payload.site' });
    expect(await hooks.get()).toMatchObject({ tool: 'calcom', mapping: { website: 'payload.site' }, signingSecret: 'whsec_one' });
    await hooks.save('calcom', {}, 'whsec_two');
    expect((await hooks.get())?.signingSecret).toBe('whsec_two');
    await hooks.save('calcom', {}, null);
    expect((await hooks.get())?.signingSecret).toBeNull();
  });

  it('records moves, cancels and ignored deliveries', async () => {
    const hooks = await store();
    for (const status of ['moved', 'cancelled', 'ignored'] as const) await hooks.record({ status }, status, null, []);
    expect((await hooks.deliveries()).map((d) => d.status).sort()).toEqual(['cancelled', 'ignored', 'moved']);
  });
});
