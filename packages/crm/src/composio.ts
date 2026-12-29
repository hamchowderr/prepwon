/**
 * The rep's own CRM through Composio: HubSpot, HighLevel and Salesforce, each through
 * Composio's tools for that toolkit, on the org's connected account. Composio
 * keeps the CRM sign-in; Prepwon never sees a token, except one HighLevel
 * sub-account's one-day access (see highlevel-access.ts).
 *
 * Tool versions are pinned by the operator with Composio's own setting
 * (`COMPOSIO_TOOLKIT_VERSION_HUBSPOT`, `COMPOSIO_TOOLKIT_VERSION_HIGHLEVEL_LOCATION`,
 * `COMPOSIO_TOOLKIT_VERSION_SALESFORCE`): the SDK refuses to run a tool on "latest".
 *
 * Prepwon writes only its own fields (`prepwon_*`), creating them the first
 * time (Salesforce gets the note only), and adds notes, which it can take away
 * again. It never changes a
 * contact's other fields.
 */
import { assertOwnFields, type Crm, type CrmContact, type CrmNote, OWN_FIELD_PREFIX } from './types.ts';

export type ComposioCrmProvider = 'hubspot' | 'gohighlevel' | 'salesforce';

/** Runs one Composio tool on the connected account and returns its data. */
export interface ToolRunner {
  execute(slug: string, args: Record<string, unknown>): Promise<Record<string, unknown>>;
}

/** The part of the Composio SDK this uses: `composio.tools.execute`. */
export interface ComposioTools {
  execute(
    slug: string,
    body: { userId: string; connectedAccountId?: string; arguments: Record<string, unknown>; customConnectionData?: unknown },
  ): Promise<{ data: Record<string, unknown>; error: string | null; successful: boolean }>;
}

export function composioRunner(tools: ComposioTools, userId: string, connectedAccountId: string): ToolRunner {
  return {
    async execute(slug, args) {
      const res = await tools.execute(slug, { userId, connectedAccountId, arguments: args });
      // The tool's error can quote the request, which may hold a prospect's details: name the tool only.
      if (!res.successful) throw new Error(`Composio ${slug} failed`);
      return res.data ?? {};
    },
  };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** A value from a tool's data: at the top, or under the `data` or `response_data` Composio may wrap it in. */
function pick(data: Obj, key: string): unknown {
  for (const at of [data, data.data, data.response_data]) if (isObj(at) && key in at) return at[key];
  return undefined;
}

const str = (v: unknown) => (v == null ? '' : String(v)).trim();
/** `prepwon_focus` becomes "Prepwon Focus". */
export const fieldLabel = (key: string) => key.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const splitName = (name?: string) => {
  const [first = '', ...rest] = (name ?? '').trim().split(/\s+/);
  return { first, last: rest.join(' ') };
};
/** HighLevel notes and Salesforce tasks are plain text. */
const plainText = (html: string) =>
  html
    .replace(/<\s*(br|\/p|\/li|\/h\d)\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** HubSpot through Composio's HubSpot toolkit. Own fields are contact properties of the same name. */
export class HubSpotCrm implements Crm {
  readonly name = 'hubspot';
  private own: Promise<Set<string>> | null = null;

  constructor(
    private readonly run: ToolRunner,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Prepwon's own contact properties that exist in this HubSpot account, read once. */
  private ownProperties(): Promise<Set<string>> {
    this.own ??= this.run.execute('HUBSPOT_READ_ALL_PROPERTIES_FOR_OBJECT_TYPE', { objectType: 'contacts' }).then((data) => {
      const results = pick(data, 'results');
      return new Set((Array.isArray(results) ? results : []).map((p) => str(isObj(p) ? p.name : '')).filter((n) => n.startsWith(OWN_FIELD_PREFIX)));
    });
    return this.own;
  }

  async findContact(email: string): Promise<CrmContact | null> {
    const own = [...(await this.ownProperties())];
    const data = await this.run.execute('HUBSPOT_SEARCH_CONTACTS_BY_CRITERIA', {
      filterGroups: [{ filters: [{ propertyName: 'email', operator: 'EQ', value: email.trim().toLowerCase() }] }],
      properties: ['email', 'firstname', 'lastname'],
      // Prepwon's fields are custom properties; the tool takes those in their own list.
      custom_properties: own,
      limit: 1,
    });
    const results = pick(data, 'results');
    const hit = Array.isArray(results) ? results.find(isObj) : undefined;
    if (!hit) return null;
    const props = isObj(hit.properties) ? hit.properties : {};
    const fields = Object.fromEntries(own.flatMap((k) => (str(props[k]) ? [[k, str(props[k])]] : [])));
    return { id: str(hit.id), email: str(props.email), firstName: str(props.firstname), lastName: str(props.lastname), fields };
  }

  async ensureContact(email: string, name?: string): Promise<string> {
    const found = await this.findContact(email);
    if (found) return found.id;
    const { first, last } = splitName(name);
    const data = await this.run.execute('HUBSPOT_CREATE_CONTACT', { email: email.trim().toLowerCase(), firstname: first, lastname: last });
    const id = str(pick(data, 'id'));
    if (!id) throw new Error('HubSpot returned no contact id');
    return id;
  }

  async writeOwnFields(contactId: string, values: Record<string, string>): Promise<void> {
    assertOwnFields(values);
    const own = await this.ownProperties();
    for (const key of Object.keys(values)) {
      if (own.has(key)) continue;
      await this.run.execute('HUBSPOT_CREATE_PROPERTY_FOR_SPECIFIED_OBJECT_TYPE', {
        objectType: 'contacts',
        name: key,
        label: fieldLabel(key),
        type: 'string',
        fieldType: 'textarea',
        groupName: 'contactinformation',
        description: 'Written by Prepwon.',
      });
      own.add(key);
    }
    // The tool refuses a custom property under `properties`, like the search above.
    await this.run.execute('HUBSPOT_UPDATE_CONTACT', { contactId, custom_properties: values });
  }

  async addNote(contactId: string, note: CrmNote): Promise<string | null> {
    const data = await this.run.execute('HUBSPOT_CREATE_CRM_OBJECT_WITH_PROPERTIES', {
      objectType: 'notes',
      properties: {
        hs_timestamp: this.now().toISOString(),
        hs_note_body: `<p><strong>${note.title.replace(/[<>&]/g, '')}</strong></p>${note.html}`,
      },
      // 202: HubSpot's own note-to-contact association.
      associations: [{ to: { id: contactId }, types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 202 }] }],
    });
    return str(pick(data, 'id')) || null;
  }

  async removeNote(_contactId: string, noteId: string): Promise<void> {
    await this.run.execute('HUBSPOT_DELETE_NOTE', { note_id: noteId });
  }
}

/** HighLevel (one location) through Composio's HighLevel Location toolkit. Own fields are contact custom fields. */
export class HighLevelCrm implements Crm {
  readonly name = 'gohighlevel';
  private fields: Promise<Map<string, string>> | null = null;

  constructor(private readonly run: ToolRunner) {}

  /** Prepwon's own contact custom fields in this location: field key (`prepwon_x`) to field id. */
  private ownFields(): Promise<Map<string, string>> {
    this.fields ??= this.run.execute('HIGHLEVEL_LOCATION_LOCATIONS_GET_CUSTOM_FIELDS', { model: 'contact' }).then((data) => {
      const list = pick(data, 'customFields');
      const map = new Map<string, string>();
      for (const f of Array.isArray(list) ? list : []) {
        if (!isObj(f)) continue;
        const key = str(f.fieldKey).replace(/^contact\./, '');
        if (key.startsWith(OWN_FIELD_PREFIX)) map.set(key, str(f.id));
      }
      return map;
    });
    return this.fields;
  }

  async findContact(email: string): Promise<CrmContact | null> {
    const data = await this.run.execute('HIGHLEVEL_LOCATION_CONTACTS_GET_DUPLICATE_CONTACT', { email: email.trim().toLowerCase() });
    const c = pick(data, 'contact');
    if (!isObj(c) || !str(c.id)) return null;
    const byId = new Map([...(await this.ownFields())].map(([k, id]) => [id, k]));
    const fields: Record<string, string> = {};
    for (const f of Array.isArray(c.customFields) ? c.customFields : []) {
      if (!isObj(f)) continue;
      const key = byId.get(str(f.id));
      const value = str(f.value ?? f.fieldValue);
      if (key && value) fields[key] = value;
    }
    return { id: str(c.id), email: str(c.email), firstName: str(c.firstName), lastName: str(c.lastName), fields };
  }

  async ensureContact(email: string, name?: string): Promise<string> {
    const found = await this.findContact(email);
    if (found) return found.id;
    const { first, last } = splitName(name);
    const data = await this.run.execute('HIGHLEVEL_LOCATION_CONTACTS_CREATE_CONTACT', {
      email: email.trim().toLowerCase(),
      first_name: first,
      last_name: last,
      source: 'Prepwon',
    });
    const c = pick(data, 'contact');
    const id = isObj(c) ? str(c.id) : '';
    if (!id) throw new Error('HighLevel returned no contact id');
    return id;
  }

  async writeOwnFields(contactId: string, values: Record<string, string>): Promise<void> {
    assertOwnFields(values);
    const own = await this.ownFields();
    for (const key of Object.keys(values)) {
      if (own.has(key)) continue;
      // HighLevel makes the field key from the name: "Prepwon Focus" becomes contact.prepwon_focus.
      const data = await this.run.execute('HIGHLEVEL_LOCATION_LOCATIONS_CREATE_CUSTOM_FIELD', { name: fieldLabel(key), model: 'contact', data_type: 'LARGE_TEXT' });
      const field = pick(data, 'customField');
      const id = isObj(field) ? str(field.id) : '';
      if (!id) throw new Error(`HighLevel did not create the ${key} field`);
      own.set(key, id);
    }
    await this.run.execute('HIGHLEVEL_LOCATION_CONTACTS_UPDATE_CONTACT', {
      contact_id: contactId,
      custom_fields: Object.entries(values).map(([key, value]) => ({ id: own.get(key)!, fieldValue: value })),
    });
  }

  async addNote(contactId: string, note: CrmNote): Promise<string | null> {
    const data = await this.run.execute('HIGHLEVEL_LOCATION_CONTACTS_CREATE_NOTE', { contact_id: contactId, body: `${note.title}\n\n${plainText(note.html)}` });
    const made = pick(data, 'note');
    return isObj(made) ? str(made.id) || null : null;
  }

  async removeNote(contactId: string, noteId: string): Promise<void> {
    await this.run.execute('HIGHLEVEL_LOCATION_CONTACTS_DELETE_NOTE', { id: noteId, contact_id: contactId });
  }
}

/** A value inside a SOQL string literal. */
const soql = (v: string) => v.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
/** The most a Salesforce task's Comments field holds. */
const TASK_TEXT_MAX = 32_000;

/**
 * Salesforce through Composio's Salesforce toolkit. A person is a Contact or,
 * before they are converted, a Lead; an id of either works in every method.
 * Notes are completed tasks, which show on the activity timeline of both.
 */
export class SalesforceCrm implements Crm {
  readonly name = 'salesforce';
  constructor(
    private readonly run: ToolRunner,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** The matching Contact, else the open Lead; the last changed one when several share the email. */
  async findContact(email: string): Promise<CrmContact | null> {
    const where = `Email = '${soql(email.trim().toLowerCase())}'`;
    for (const from of [`Contact WHERE ${where}`, `Lead WHERE ${where} AND IsConverted = false`]) {
      const data = await this.run.execute('SALESFORCE_RUN_SOQL_QUERY', {
        query: `SELECT Id, Email, FirstName, LastName FROM ${from} ORDER BY LastModifiedDate DESC LIMIT 1`,
      });
      const records = pick(data, 'records');
      const hit = Array.isArray(records) ? records.find(isObj) : undefined;
      if (hit && str(hit.Id)) return { id: str(hit.Id), email: str(hit.Email), firstName: str(hit.FirstName), lastName: str(hit.LastName), fields: {} };
    }
    return null;
  }

  async ensureContact(email: string, name?: string, company?: string): Promise<string> {
    const found = await this.findContact(email);
    if (found) return found.id;
    const address = email.trim().toLowerCase();
    const { first, last } = splitName(name);
    const data = await this.run.execute('SALESFORCE_CREATE_LEAD', {
      Email: address,
      // Salesforce requires a last name and a company on every lead.
      ...(last ? { FirstName: first, LastName: last } : { LastName: first || address.split('@')[0] }),
      Company: company?.trim() || 'Not Provided',
      // No person has this email: a rule that matches on a similar name must not lose the report.
      allow_duplicates: true,
    });
    const id = str(pick(data, 'id'));
    if (!id) throw new Error('Salesforce returned no lead id');
    return id;
  }

  /**
   * Writes nothing: Salesforce hides a field added through its API from every
   * user until an admin grants access to it. The note carries the same content.
   */
  async writeOwnFields(_contactId: string, values: Record<string, string>): Promise<void> {
    assertOwnFields(values);
  }

  async addNote(contactId: string, note: CrmNote): Promise<string> {
    const data = await this.run.execute('SALESFORCE_CREATE_TASK', {
      who_id: contactId,
      subject: note.title,
      description: plainText(note.html).slice(0, TASK_TEXT_MAX),
      status: 'Completed',
      activity_date: this.now().toISOString().slice(0, 10),
    });
    const id = str(pick(data, 'id'));
    if (!id) throw new Error('Salesforce returned no task id');
    return id;
  }

  async removeNote(_contactId: string, noteId: string): Promise<void> {
    await this.run.execute('SALESFORCE_DELETE_SOBJECT', { id: noteId, sobject_name: 'Task' });
  }
}

const ADAPTERS: Record<ComposioCrmProvider, new (run: ToolRunner) => Crm> = { hubspot: HubSpotCrm, gohighlevel: HighLevelCrm, salesforce: SalesforceCrm };

export function composioCrm(provider: ComposioCrmProvider, run: ToolRunner): Crm {
  return new ADAPTERS[provider](run);
}
