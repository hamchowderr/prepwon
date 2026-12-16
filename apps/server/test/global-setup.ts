/**
 * Starts AIMock for the run on the fixtures in `test/fixtures/aimock/`, on a
 * free port on 127.0.0.1, and stops it when the run ends. Every model call in
 * the server's tests is answered from there; nothing leaves the machine.
 */
import { fileURLToPath } from 'node:url';

import { LLMock } from '@copilotkit/aimock';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    aimockUrl: string;
  }
}

export default async function setup(project: TestProject) {
  const mock = new LLMock({ host: '127.0.0.1', port: 0, strict: true });
  mock.loadFixtureDir(fileURLToPath(new URL('./fixtures/aimock', import.meta.url)));
  project.provide('aimockUrl', (await mock.start()).replace(/\/$/, ''));
  return async () => {
    await mock.stop();
  };
}
