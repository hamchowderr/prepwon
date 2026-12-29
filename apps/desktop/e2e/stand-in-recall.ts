import { fakeSdk } from '../test/fake-sdk.ts';

/** Loaded inside the app in place of Recall's SDK. A test reaches it by this name. */
const recall = fakeSdk();
Object.assign(globalThis, { recall });

export default recall.sdk;
