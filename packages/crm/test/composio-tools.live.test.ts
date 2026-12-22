import { describe, expect, it } from 'vitest';
import schemas from './fixtures/composio-input-schemas.json';

/** The toolkit versions production pins with COMPOSIO_TOOLKIT_VERSION_*. */
const PINNED = { HUBSPOT: '20261211_00', HIGHLEVEL_LOCATION: '20261216_00', SALESFORCE: '20261211_00' };

type Schema = { required?: string[]; properties?: Record<string, Schema>; items?: Schema };

/** Every argument path in a schema, nested ones too, with a * on the required ones. */
const argumentPaths = (schema: Schema, at = ''): string[] => [
  ...Object.entries(schema.properties ?? {}).flatMap(([key, value]) => [`${at}${key}${schema.required?.includes(key) ? '*' : ''}`, ...argumentPaths(value, `${at}${key}.`)]),
  ...(schema.items ? argumentPaths(schema.items, `${at}[].`) : []),
];

/**
 * Asks Composio for every tool the adapters call, at the pinned version. Tools are
 * renamed between versions, so a schema saved from another version hides a tool that is
 * gone. Reads only; needs COMPOSIO_LIVE=1 and COMPOSIO_API_KEY.
 */
describe.skipIf(process.env.COMPOSIO_LIVE !== '1')('Composio tools at the pinned versions', () => {
  it.each(Object.entries(schemas))('%s exists and takes the saved arguments', async (slug, saved) => {
    const version = Object.entries(PINNED).find(([toolkit]) => slug.startsWith(`${toolkit}_`))?.[1];
    const res = await fetch(`https://backend.composio.dev/api/v3/tools/${slug}?version=${version}`, { headers: { 'x-api-key': process.env.COMPOSIO_API_KEY! } });
    expect(res.status).toBe(200);
    const live = ((await res.json()) as { input_parameters: Schema }).input_parameters;
    expect(argumentPaths(live).sort()).toEqual(argumentPaths(saved as Schema).sort());
  }, 20_000);
});
