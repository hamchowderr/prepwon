import { describe, expect, it } from 'vitest';

import { type ComposioTools, composioCrm, composioRunner, fieldLabel, HubSpotCrm } from '../src/index.ts';
import results from './fixtures/composio.json';

type Result = { data: Record<string, unknown>; error: string | null; successful: boolean };
const fixtures = results as unknown as Record<string, Result>;

/** Composio's tools.execute, answering from the fixtures and recording each call. */
function fakeComposio(overrides: Record<string, string> = {}) {
  const calls: { slug: string; userId: string; account: string; args: Record<string, unknown> }[] = [];
  const tools: ComposioTools = {
    async execute(slug, body) {
      calls.push({ slug, userId: body.userId, account: body.connectedAccountId, args: body.arguments });
      const result = fixtures[overrides[slug] ?? slug];
      if (!result) throw new Error(`no fixture for ${slug}`);
      return result;
    },
  };
  return { tools, calls, run: composioRunner(tools, 'org1:crm', 'ca_1') };
}

describe('HubSpot through Composio', () => {
  it('reads a contact with only its own Prepwon fields', async () => {
    const c = fakeComposio();
    const contact = await composioCrm('hubspot', c.run).findContact(' Dana@Roofing.test ');
    expect(contact).toEqual({ id: '51', email: 'dana@roofing.test', firstName: 'Dana', lastName: 'Reyes', fields: { prepwon_focus: 'Conversion' } });
    expect(c.calls.map((x) => [x.slug, x.userId, x.account])).toEqual([
      ['HUBSPOT_READ_ALL_PROPERTIES_FOR_OBJECT_TYPE', 'org1:crm', 'ca_1'],
      ['HUBSPOT_SEARCH_CONTACTS_BY_CRITERIA', 'org1:crm', 'ca_1'],
    ]);
    expect(c.calls[1]!.args).toEqual({
      filterGroups: [{ filters: [{ propertyName: 'email', operator: 'EQ', value: 'dana@roofing.test' }] }],
      properties: ['email', 'firstname', 'lastname', 'prepwon_focus'],
      limit: 1,
    });
  });

  it('adds a missing contact, creates a missing own field once, and writes a note on the contact', async () => {
    const c = fakeComposio({ HUBSPOT_SEARCH_CONTACTS_BY_CRITERIA: 'HUBSPOT_SEARCH_CONTACTS_BY_CRITERIA_EMPTY' });
    const crm = new HubSpotCrm(c.run, () => new Date('2026-12-16T12:00:00Z'));
    expect(await crm.ensureContact('new@roofing.test', 'Sam Lee Ortiz')).toBe('77');
    expect(c.calls.at(-1)!.args).toEqual({ email: 'new@roofing.test', firstname: 'Sam', lastname: 'Lee Ortiz' });

    await crm.writeOwnFields('77', { prepwon_focus: 'Conversion', prepwon_report: 'Ready' });
    await crm.writeOwnFields('77', { prepwon_report: 'Ready again' });
    const created = c.calls.filter((x) => x.slug === 'HUBSPOT_CREATE_PROPERTY_FOR_SPECIFIED_OBJECT_TYPE');
    expect(created.map((x) => x.args)).toEqual([
      { objectType: 'contacts', name: 'prepwon_report', label: 'Prepwon Report', type: 'string', fieldType: 'textarea', groupName: 'contactinformation', description: 'Written by Prepwon.' },
    ]);
    expect(c.calls.filter((x) => x.slug === 'HUBSPOT_UPDATE_CONTACT').map((x) => x.args)).toEqual([
      { contactId: '77', custom_properties: { prepwon_focus: 'Conversion', prepwon_report: 'Ready' } },
      { contactId: '77', custom_properties: { prepwon_report: 'Ready again' } },
    ]);

    await crm.addNote('77', { title: 'Prepwon Report', html: '<p>Focus: Conversion</p>', kind: 'note' });
    expect(c.calls.at(-1)).toMatchObject({
      slug: 'HUBSPOT_CREATE_NOTE',
      args: {
        hs_timestamp: '2026-12-16T12:00:00.000Z',
        hs_note_body: '<p><strong>Prepwon Report</strong></p><p>Focus: Conversion</p>',
        associations: [{ to: { id: '77' }, types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 202 }] }],
      },
    });
  });

  it('refuses to write any field Prepwon does not own, before calling the CRM', async () => {
    const c = fakeComposio();
    await expect(composioCrm('hubspot', c.run).writeOwnFields('51', { prepwon_focus: 'x', lifecyclestage: 'customer' })).rejects.toThrow('refused: lifecyclestage');
    expect(c.calls).toEqual([]);
  });
});

describe('HighLevel through Composio', () => {
  it('reads a contact with only its own Prepwon fields', async () => {
    const c = fakeComposio();
    expect(await composioCrm('gohighlevel', c.run).findContact('dana@roofing.test')).toEqual({
      id: 'ghl_c1',
      email: 'dana@roofing.test',
      firstName: 'Dana',
      lastName: 'Reyes',
      fields: { prepwon_focus: 'Conversion' },
    });
  });

  it('adds a missing contact, creates a missing own field, writes by field id, and adds a plain-text note', async () => {
    const c = fakeComposio({ HIGHLEVEL_LOCATION_CONTACTS_GET_DUPLICATE_CONTACT: 'HIGHLEVEL_LOCATION_CONTACTS_GET_DUPLICATE_CONTACT_EMPTY' });
    const crm = composioCrm('gohighlevel', c.run);
    expect(await crm.ensureContact('new@roofing.test', 'Sam Ortiz')).toBe('ghl_new');
    expect(c.calls.find((x) => x.slug === 'HIGHLEVEL_LOCATION_CONTACTS_CREATE_CONTACT')!.args).toEqual({ email: 'new@roofing.test', first_name: 'Sam', last_name: 'Ortiz', source: 'Prepwon' });

    await crm.writeOwnFields('ghl_new', { prepwon_focus: 'Conversion', prepwon_report: 'Ready' });
    expect(c.calls.filter((x) => x.slug === 'HIGHLEVEL_LOCATION_LOCATIONS_CREATE_CUSTOM_FIELD').map((x) => x.args)).toEqual([
      { name: 'Prepwon Report', model: 'contact', data_type: 'LARGE_TEXT' },
    ]);
    expect(c.calls.find((x) => x.slug === 'HIGHLEVEL_LOCATION_CONTACTS_UPDATE_CONTACT')!.args).toEqual({
      contact_id: 'ghl_new',
      custom_fields: [
        { id: 'cf_focus', field_value: 'Conversion' },
        { id: 'cf_report', field_value: 'Ready' },
      ],
    });

    await crm.addNote('ghl_new', { title: 'Prepwon Report', html: '<p>Focus: Conversion &amp; speed</p><ul><li>Ask about replies</li></ul>', kind: 'note' });
    expect(c.calls.at(-1)!.args).toEqual({ contact_id: 'ghl_new', body: 'Prepwon Report\n\nFocus: Conversion & speed\n- Ask about replies' });
  });

  it('refuses a field Prepwon does not own and names only the tool when one fails', async () => {
    const c = fakeComposio();
    await expect(composioCrm('gohighlevel', c.run).writeOwnFields('ghl_c1', { lead_source: 'x' })).rejects.toThrow('refused: lead_source');
    const failing = composioRunner({ execute: async () => ({ data: {}, error: 'bad request for dana@roofing.test', successful: false }) }, 'u', 'a');
    await expect(failing.execute('HIGHLEVEL_LOCATION_CONTACTS_CREATE_NOTE', {})).rejects.toThrow(/^Composio HIGHLEVEL_LOCATION_CONTACTS_CREATE_NOTE failed$/);
  });

  it('labels a field from its key', () => {
    expect(fieldLabel('prepwon_likely_problems')).toBe('Prepwon Likely Problems');
  });
});
