import { readdirSync, readFileSync } from 'node:fs';
import { findPackageJSON } from 'node:module';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const manifest = (dir: string) => new URL(`../../../${dir}/package.json`, import.meta.url);
const read = (path: string | URL) => JSON.parse(readFileSync(path, 'utf8')) as { version: string; dependencies?: Record<string, string> };
const installed = (name: string, from: URL) => read(findPackageJSON(name, from)!).version;

it('runs shared packages on the versions their own tests use', () => {
  // The built server loads every outside package from apps/server, also the ones packages/* list.
  const server = manifest('apps/server');
  const own = Object.keys(read(server).dependencies!);
  const packages = readdirSync(fileURLToPath(new URL('../../../packages', import.meta.url))).map((p) => manifest(`packages/${p}`));
  const shared = packages.flatMap((at) => Object.keys(read(at).dependencies ?? {}).filter((d) => own.includes(d) && !d.startsWith('@prepwon/')).map((d) => ({ d, at })));
  expect(shared.map(({ d }) => d)).toContain('better-auth');
  expect(shared.filter(({ d, at }) => installed(d, at) !== installed(d, server)).map(({ d }) => d)).toEqual([]);
});
