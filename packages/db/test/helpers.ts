import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach } from 'vitest';

import { removeDir } from './remove-dir.ts';

/** A temporary folder, removed after the test. */
export function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'prepwon-db-'));
  afterEach(() => removeDir(dir));
  return dir;
}
