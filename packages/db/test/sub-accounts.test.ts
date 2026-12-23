import { createClient } from '@libsql/client';
import { expect, it } from 'vitest';

import { migrate, ORG_MIGRATIONS, subAccountStore } from '../src/index.ts';

it('keeps one picked sub-account per connection', async () => {
  const db = createClient({ url: ':memory:' });
  await migrate(db, ORG_MIGRATIONS);
  const store = subAccountStore(db);
  expect(await store.get('ca_1')).toBeNull();
  await store.set('ca_1', 'north');
  await store.set('ca_1', 'south');
  expect(await store.get('ca_1')).toBe('south');
  expect(await store.get('ca_2')).toBeNull();
  db.close();
});
