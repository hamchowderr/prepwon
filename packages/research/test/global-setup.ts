/**
 * Starts AIMock for the run, serving the fixtures in `test/fixtures/aimock/`,
 * on a free port on 127.0.0.1, and stops it when the run ends. Test files read
 * its url as `AIMOCK_URL` (set by `test/setup.ts` from what this provides), so
 * `npm test` needs nothing started beforehand and nothing leaves the machine.
 */
import { fileURLToPath } from 'node:url';

import { LLMock } from '@copilotkit/aimock';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The AIMock origin for this run. Read it with `inject('aimockUrl')`. */
    aimockUrl: string;
  }
}

export default async function setup(project: TestProject) {
  const mock = new LLMock({ host: '127.0.0.1', port: 0, strict: true });
  mock.loadFixtureDir(fileURLToPath(new URL('./fixtures/aimock', import.meta.url)));

  const url = (await mock.start()).replace(/\/$/, '');
  project.provide('aimockUrl', url);

  return async () => {
    await mock.stop();
  };
}
