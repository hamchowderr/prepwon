import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Vitest global setup: puts every temporary folder of a run inside one, and deletes that one
 * at the end. Windows cannot delete an open file, and libsql 0.5.29 keeps a closed database's
 * file open until garbage collection (tursodatabase/libsql-js#228), so a test cannot reliably
 * delete its own folder. Once the test processes have exited, nothing holds the files.
 */
export default function setup(): () => void {
  const root = mkdtempSync(join(tmpdir(), 'prepwon-tests-'));
  // os.tmpdir() reads TMPDIR on Linux and macOS, TEMP and TMP on Windows.
  process.env.TMPDIR = process.env.TEMP = process.env.TMP = root;
  return () => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
