/** The CRM interface every adapter implements. */
export interface CrmContact {
  /** The CRM's own id, as a string for every CRM. */
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  /** Custom field values by key, blank values left out. */
  fields: Record<string, string>;
}

export interface CrmNote {
  title: string;
  /** HTML body. */
  html: string;
  kind: 'note' | 'meeting';
}

export interface Crm {
  /** Which CRM this is. An id saved from one means nothing in another. */
  readonly name: string;
  /** The contact with exactly this email, or null. Never creates one. */
  findContact(email: string): Promise<CrmContact | null>;
  /** The contact's id; a missing contact is added with no marketing consent. `company` is used by CRMs that need one. */
  ensureContact(email: string, name?: string, company?: string): Promise<string>;
  /** Set Prepwon's own fields on a contact, where the CRM has them. Any other key is refused. */
  writeOwnFields(contactId: string, values: Record<string, string>): Promise<void>;
  /** The new note's id, or null when the CRM gave none. */
  addNote(contactId: string, note: CrmNote): Promise<string | null>;
  /** Takes away a note `addNote` made. Throws when the CRM does not. */
  removeNote(contactId: string, noteId: string): Promise<void>;
}

export const OWN_FIELD_PREFIX = 'prepwon_';

/** Throws unless every key is one of Prepwon's own fields. */
export function assertOwnFields(values: Record<string, string>): void {
  const foreign = Object.keys(values).filter((key) => !key.startsWith(OWN_FIELD_PREFIX));
  if (foreign.length > 0) {
    throw new Error(`Prepwon only writes its own CRM fields (${OWN_FIELD_PREFIX}*); refused: ${foreign.join(', ')}`);
  }
}
