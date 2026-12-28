import type { BetaStore, ControlDb, orgLibrary, UserOrg } from "@prepwon/db";
import { isPersonalEmail, PLAYBOOK_TEMPLATES } from "@prepwon/domain";
import { normalizeWebsite } from "../sign-in";

/**
 * First sign-in: a user with no organisation names their company and its
 * website; that creates the organisation and makes them its owner.
 */
export type SetupFields = { name: string; website: string };
export type SetupErrors = Partial<Record<keyof SetupFields, string>>;

const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i;

export function validateSetup(fields: SetupFields): SetupErrors {
  const errors: SetupErrors = {};
  const name = fields.name.trim();
  const website = normalizeWebsite(fields.website);
  if (!name) errors.name = "Enter your company's name.";
  else if (name.length > 120) errors.name = "Keep the name under 120 characters.";
  if (!website) errors.website = "Enter your company's website, like yourcompany.com.";
  else if (!HOST.test(website)) errors.website = "That doesn't look like a website. Try yourcompany.com.";
  return errors;
}

/**
 * The organisation the app opens for this user: the one they last switched
 * to (`preferred`) when they are still in it, else their first one, or null
 * before setup.
 */
export async function currentOrg(control: ControlDb, userId: string, preferred?: string | null): Promise<UserOrg | null> {
  return pickOrg(await control.orgsForUser(userId), preferred);
}

export function pickOrg(orgs: UserOrg[], preferred?: string | null): UserOrg | null {
  return (preferred ? orgs.find((o) => o.id === preferred) : undefined) ?? orgs[0] ?? null;
}

/** A company's website: the one given, else the domain of a work email, else "". */
export function companyWebsite(given: string | null | undefined, email: string): string {
  return normalizeWebsite(given ?? "") || (isPersonalEmail(email) ? "" : normalizeWebsite(email.split("@")[1] ?? ""));
}

/** The website of the company this email signed up for: setup must not ask for it twice. */
export async function signUpWebsite(beta: Pick<BetaStore, "get">, email: string): Promise<string> {
  return companyWebsite((await beta.get(email))?.website, email);
}

/** Adds each picked industry's playbook, leaving out unknown ones and ones the company has. */
export async function addPlaybooks(lib: Pick<ReturnType<typeof orgLibrary>, "playbooks" | "addPlaybook">, picked: string[]): Promise<void> {
  const has = new Set((await lib.playbooks()).map((p) => p.templateId));
  for (const templateId of new Set(picked)) {
    if (!has.has(templateId) && PLAYBOOK_TEMPLATES.some((t) => t.id === templateId)) await lib.addPlaybook({ templateId });
  }
}

export type SetupResult = { ok: true; org: UserOrg } | { ok: false; errors: SetupErrors };

/**
 * Creates the user's organisation and adds them as owner. A user who already
 * has one gets it back unchanged, so a double submit makes one organisation.
 */
export function setupOrg(control: ControlDb, userId: string, fields: SetupFields): Promise<SetupResult> {
  // One setup at a time per user on this server, so two quick submits make one organisation.
  const running = inFlight.get(userId);
  if (running) return running;
  const run = createOrgOnce(control, userId, fields).finally(() => inFlight.delete(userId));
  inFlight.set(userId, run);
  return run;
}

const inFlight = new Map<string, Promise<SetupResult>>();

async function createOrgOnce(control: ControlDb, userId: string, fields: SetupFields): Promise<SetupResult> {
  const existing = await currentOrg(control, userId);
  if (existing) return { ok: true, org: existing };
  const errors = validateSetup(fields);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const org = await control.createOrg({ name: fields.name.trim(), website: normalizeWebsite(fields.website) });
  await control.addMember(org.id, userId, "owner");
  return { ok: true, org: { ...org, role: "owner" } };
}
