/**
 * FluentCRM over its REST API (`/wp-json/fluent-crm/v2`), signed in with a
 * WordPress application password (`user:password`).
 */
import { assertOwnFields, type Crm, type CrmContact, type CrmNote } from './types.ts';

export interface FluentCrmOptions {
  /** The WordPress site, e.g. https://crm.example.com. */
  url: string;
  /** A WordPress application password as `user:password`. */
  auth: string;
  fetch?: typeof fetch;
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
  private readonly baseUrl: string;
  private readonly authHeader: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: FluentCrmOptions) {
    this.baseUrl = options.url.replace(/\/$/, '');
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
    if (!res.ok) throw new Error(`FluentCRM ${method} ${path.split('?')[0]} answered ${res.status}`);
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

  async writeOwnFields(contactId: string, values: Record<string, string>): Promise<void> {
    assertOwnFields(values);
    await this.call('PUT', `/subscribers/${encodeURIComponent(contactId)}`, { custom_values: values });
  }

  async addNote(contactId: string, note: CrmNote): Promise<void> {
    await this.call('POST', `/subscribers/${encodeURIComponent(contactId)}/notes`, {
      note: { title: note.title, description: note.html, type: note.kind },
    });
  }

  /**
   * Sends one email to a contact through FluentCRM's "send email to contact"
   * (the site's own mail setup). FluentCRM-only, so it is not on the Crm interface.
   */
  async sendEmail(contactId: string, subject: string, html: string): Promise<void> {
    await this.call('POST', `/subscribers/${encodeURIComponent(contactId)}/emails/send`, {
      campaign: { email_subject: subject, email_body: html },
    });
  }
}
