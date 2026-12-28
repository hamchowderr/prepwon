/**
 * The research is a package of its own: it imports no web framework and no run
 * history database. Checked on every import in `src/` and on the package's
 * declared dependencies.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const FORBIDDEN = /^(next(\/|$)|@next\/|mysql2|@dolthub\/|dolt|@libsql\/|@mastra\/libsql|@upstash\/)/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? sourceFiles(join(dir, entry.name)) : entry.name.endsWith('.ts') ? [join(dir, entry.name)] : []
  );
}

function importsOf(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  return [...text.matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)].map((match) => match[1]!);
}

describe('package boundaries', () => {
  it('imports nothing from Next.js or Dolt in src/', () => {
    const imports = sourceFiles(join(root, 'src')).flatMap(importsOf);

    expect(imports.length).toBeGreaterThan(0);
    expect(imports.filter((specifier) => FORBIDDEN.test(specifier))).toEqual([]);
    expect(imports.filter((specifier) => specifier.startsWith('@/'))).toEqual([]);
  });

  it('declares no Next.js or Dolt dependency', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });

    expect(names.filter((name) => FORBIDDEN.test(name))).toEqual([]);
  });
});
