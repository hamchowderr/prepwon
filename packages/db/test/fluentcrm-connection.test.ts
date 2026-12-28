import { createClient } from '@libsql/client';
import { expect, it } from 'vitest';

import { fluentCrmStore, migrate, ORG_MIGRATIONS } from '../src/index.ts';

it('keeps one FluentCRM connection per company', async () => {
  const db = createClient({ url: ':memory:' });
  await migrate(db, ORG_MIGRATIONS);
  let at = new Date('2026-12-23T10:00:00Z');
  const store = fluentCrmStore(db, () => at);
  expect(await store.get()).toBeNull();
  await store.save('https://a.example', 'sealed-1');
  at = new Date('2026-12-24T10:00:00Z');
  await store.save('https://b.example', 'sealed-2');
  expect(await store.get()).toEqual({ site: 'https://b.example', access: 'sealed-2', connectedAt: '2026-12-24T10:00:00.000Z' });
  await store.remove();
  expect(await store.get()).toBeNull();
  db.close();
});
