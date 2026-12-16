/** One engine instance per test file, with the default in-memory storage. */
import { createResearchMastra } from '../src/index.ts';

export const mastra = createResearchMastra();
