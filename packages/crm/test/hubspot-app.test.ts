import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const app = JSON.parse(readFileSync(new URL('../hubspot-app/src/app/app-hsmeta.json', import.meta.url), 'utf8'));

test('the HubSpot app asks for contacts and contact fields only', () => {
  expect([...app.config.auth.requiredScopes].sort()).toEqual([
    'crm.objects.contacts.read',
    'crm.objects.contacts.write',
    'crm.schemas.contacts.read',
    'crm.schemas.contacts.write',
    'oauth',
  ]);
  expect(app.config.auth.optionalScopes).toEqual([]);
  expect(app.config.auth.conditionallyRequiredScopes).toEqual([]);
});

test('any HubSpot account can install it, and sign-ins return to Composio', () => {
  expect(app.config.distribution).toBe('marketplace');
  expect(app.config.auth.type).toBe('oauth');
  expect(app.config.auth.redirectUrls).toEqual(['https://backend.composio.dev/api/v1/auth-apps/add']);
});
