import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Vitest global setup: puts every temporary folder of a run inside one, and deletes that one
 * at the end. Windows cannot delete an open file, and libsql 0.5.29 keeps a closed database's
 * file open until garbage collection (tursodatabase/libsql-js#228), so a test cannot reliably
 * delete its own folder. Once the test processes have exited, nothing holds the files for long.
 * rm waits and retries on Windows; Node 24's rmSync ignores maxRetries there and fails at once.
 */
export default function setup(): () => Promise<void> {
  const root = mkdtempSync(join(tmpdir(), 'prepwon-tests-'));
  // os.tmpdir() reads TMPDIR on Linux and macOS, TEMP and TMP on Windows.
  process.env.TMPDIR = process.env.TEMP = process.env.TMP = root;
  return () => rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
}
