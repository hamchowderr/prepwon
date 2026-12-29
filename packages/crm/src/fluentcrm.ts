/**
 * FluentCRM over its REST API (`/wp-json/fluent-crm/v2`), signed in with a
 * WordPress application password (`user:password`).
 */
import { fieldLabel } from './composio.ts';
import { assertOwnFields, type Crm, type CrmContact, type CrmNote } from './types.ts';

export interface FluentCrmOptions {
  /** The WordPress site, e.g. https://crm.example.com. */
  url: string;
  /** A WordPress application password as `user:password`. */
  auth: string;
  fetch?: typeof fetch;
}

/** A contact field as FluentCRM keeps it. The whole list is saved at once. */
interface FieldDefinition {
  type: string;
  label: string;
  slug: string;
  group?: string;
}

interface Subscriber {
  id: number;
  email: string;
  first_name?: string | null;
  last_name?: string | null;
  /** FluentCRM sends `[]` when a contact has no custom fields. */
  custom_fields?: Record<string, unknown> | unknown[] | null;
}

function fieldText(value: unknown): string {
  return (Array.isArray(value) ? value.join(', ') : String(value ?? '')).trim();
}

function toContact(s: Subscriber): CrmContact {
  const raw = s.custom_fields && typeof s.custom_fields === 'object' && !Array.isArray(s.custom_fields) ? s.custom_fields : {};
  const fields = Object.fromEntries(
    Object.entries(raw).flatMap(([key, value]) => {
      const text = fieldText(value);
      return text ? [[key, text]] : [];
    }),
  );
  return { id: String(s.id), email: s.email, firstName: s.first_name ?? '', lastName: s.last_name ?? '', fields };
}

export class FluentCrm implements Crm {
  /** Names the site too: its ids are small numbers, which another site has as well. */
  readonly name: string;
  private readonly baseUrl: string;
  private readonly authHeader: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: FluentCrmOptions) {
    this.baseUrl = options.url.replace(/\/$/, '');
    this.name = `fluentcrm ${this.baseUrl}`;
    this.authHeader = `Basic ${Buffer.from(options.auth).toString('base64')}`;
    this.fetchImpl = options.fetch ?? fetch;
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await this.fetchImpl(`${this.baseUrl}/wp-json/fluent-crm/v2${path}`, {
      method,
      headers: { authorization: this.authHeader, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    // The status only: FluentCRM's error bodies can echo the request.
    if (!res.ok) throw Object.assign(new Error(`FluentCRM ${method} ${path.split('?')[0]} answered ${res.status}`), { status: res.status });
    return (await res.json()) as T;
  }

  private async search(email: string): Promise<Subscriber | null> {
    const lower = email.trim().toLowerCase();
    const res = await this.call<{ subscribers: { data: Subscriber[] } }>(
      'GET',
      `/subscribers?search=${encodeURIComponent(lower)}&per_page=10&custom_fields=true`,
    );
    return res.subscribers.data.find((s) => s.email.toLowerCase() === lower) ?? null;
  }

  async findContact(email: string): Promise<CrmContact | null> {
    const found = await this.search(email);
    return found ? toContact(found) : null;
  }

  /** A new contact is `transactional` (no marketing opt-in); an existing one keeps its status. */
  async ensureContact(email: string, name = ''): Promise<string> {
    const found = await this.search(email);
    if (found) return String(found.id);
    const [first = '', ...rest] = name.trim().split(/\s+/);
    const created = await this.call<{ contact: { id: number } }>('POST', '/subscribers', {
      email: email.trim().toLowerCase(),
      first_name: first,
      last_name: rest.join(' '),
      status: 'transactional',
    });
    return String(created.contact.id);
  }

  /** Reads for real. `refused`: the sign-in no longer works or may not manage FluentCRM. */
  async check(contacts = false): Promise<'ready' | 'refused' | 'failed'> {
    try {
      await this.fieldDefinitions();
      if (contacts) await this.call('GET', '/subscribers?per_page=1');
      return 'ready';
    } catch (error) {
      const { status } = error as { status?: number };
      return status === 401 || status === 403 ? 'refused' : 'failed';
    }
  }

  private async fieldDefinitions(): Promise<FieldDefinition[]> {
    const { fields } = await this.call<{ fields?: FieldDefinition[] }>('GET', '/custom-fields/contacts');
    // Saving replaces the whole list, so an answer without one must never be read as an empty list.
    if (!Array.isArray(fields)) throw new Error('FluentCRM did not list its contact fields');
    return fields;
  }

  /** FluentCRM drops a value whose field is not set up, so a missing one is added first, beside every field already there. */
  private async addMissingFields(keys: string[]): Promise<void> {
    const before = await this.fieldDefinitions();
    const missing = keys.filter((key) => !before.some((f) => f.slug === key));
    if (!missing.length) return;
    const added = missing.map((slug) => ({ type: 'textarea', label: fieldLabel(slug), slug, group: 'Prepwon' }));
    await this.call('PUT', '/custom-fields/contacts', { fields: [...before, ...added] });
    const after = new Set((await this.fieldDefinitions()).map((f) => f.slug));
    if (![...before.map((f) => f.slug), ...missing].every((slug) => after.has(slug))) throw new Error('FluentCRM did not keep its contact fields');
  }

  async writeOwnFields(contactId: string, values: Record<string, string>): Promise<void> {
    assertOwnFields(values);
    if (!Object.keys(values).length) return;
    await this.addMissingFields(Object.keys(values));
    await this.call('PUT', `/subscribers/${encodeURIComponent(contactId)}`, { custom_values: values });
  }

  async addNote(contactId: string, note: CrmNote): Promise<string | null> {
    const made = await this.call<{ note?: { id?: number | string } }>('POST', `/subscribers/${encodeURIComponent(contactId)}/notes`, {
      note: { title: note.title, description: note.html, type: note.kind },
    });
    return made.note?.id ? String(made.note.id) : null;
  }

  async removeNote(contactId: string, noteId: string): Promise<void> {
    await this.call('DELETE', `/subscribers/${encodeURIComponent(contactId)}/notes/${encodeURIComponent(noteId)}`);
  }
}
