import { rmSync } from 'node:fs';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';

/**
 * Deletes a temporary folder that held libSQL databases. libsql 0.5.29 keeps a closed
 * database's file open until its prepared statements are garbage-collected, and Windows
 * cannot delete an open file. Each try collects garbage and yields, so the statements'
 * finalizers run and release the file.
 * Upstream: tursodatabase/libsql-js#228, fixed by #236 in 0.6.0 pre-releases only; drop this
 * once @libsql/client depends on a stable libsql with that fix.
 */
export async function removeDir(dir: string): Promise<void> {
  // A context made after the flag is set has gc(), so no process needs starting with --expose-gc.
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc') as () => void;
  for (let attempt = 1; ; attempt++) {
    gc();
    await new Promise((resolve) => setTimeout(resolve, 10));
    try {
      return rmSync(dir, { recursive: true, force: true });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (attempt >= 200 || (code !== 'EBUSY' && code !== 'EPERM')) throw error;
    }
  }
}
