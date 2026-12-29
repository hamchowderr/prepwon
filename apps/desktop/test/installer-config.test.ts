import { afterEach, expect, it, vi } from 'vitest';

/** The installer's settings as electron-builder reads them. */
async function settings() {
  vi.resetModules();
  const file = '../electron-builder.config.mjs';
  return (await import(file)).default as { forceCodeSigning: boolean; win: { azureSignOptions?: Record<string, string>; signExts?: string[] } };
}

afterEach(() => void vi.unstubAllEnvs());

it('signs a release, and stops a build it could not sign', async () => {
  vi.stubEnv('PREPWON_SIGN', '1');
  const { forceCodeSigning, win } = await settings();
  expect(forceCodeSigning).toBe(true);
  expect(win.azureSignOptions).toMatchObject({ publisherName: 'Otaku Financial Management LLC' });
  // Programs are signed anyway. Recall wants its libraries signed as well.
  expect(win.signExts).toEqual(['.dll']);
});

it('leaves every other build unsigned, even with a Microsoft sign-in around', async () => {
  vi.stubEnv('PREPWON_SIGN', undefined);
  vi.stubEnv('AZURE_CLIENT_ID', 'someone');
  const { forceCodeSigning, win } = await settings();
  expect(forceCodeSigning).toBe(false);
  expect(win.azureSignOptions).toBeUndefined();
});
