/**
 * Which HighLevel sub-account a connection works on. An agency can install the
 * app on several sub-accounts; Composio's tools then refuse every call until
 * one is named, and it cannot be named on an existing connection. So Prepwon
 * keeps the owner's choice and asks HighLevel for that sub-account's own
 * one-day access, through the connection, right before it is used. The access
 * stays in memory: it is never stored, logged or shown.
 */
import { type ComposioTools, composioRunner, type ToolRunner } from './composio.ts';

export interface SubAccount {
  id: string;
  name: string;
}

/** The parts of the Composio SDK this uses: `tools.execute` and `tools.proxyExecute`. */
export interface HighLevelTools extends ComposioTools {
  proxyExecute(body: {
    endpoint: string;
    method: 'GET' | 'POST';
    body?: unknown;
    parameters?: { in: 'header'; name: string; value: string }[];
    connectedAccountId: string;
    userId: string;
  }): Promise<{ status: number; data?: unknown }>;
}

export type HighLevelAccess =
  /** `choices` holds every installed sub-account when there are several. */
  | { state: 'ready'; subAccount: SubAccount; choices: SubAccount[]; run: ToolRunner }
  | { state: 'choose'; choices: SubAccount[] }
  | { state: 'inactive' }
  | { state: 'failed' };

const API = 'https://services.leadconnectorhq.com';
const READ = 'HIGHLEVEL_LOCATION_LOCATIONS_GET_LOCATION';

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** The sub-accounts Composio names when a connection has several: "… installed sub-accounts: <id> (<name>), <id> (<name>). Set …". */
export function installedSubAccounts(message: string): SubAccount[] {
  const list = /several installed sub-accounts:\s*([\s\S]+?)\.\s+Set the Agency Location ID/i.exec(message)?.[1];
  if (!list) return [];
  // A name can hold commas and brackets, so split only where a new id starts.
  return list.split(/,\s+(?=[A-Za-z0-9]{16,32} \()/).flatMap((part) => {
    const m = /^([A-Za-z0-9]{16,32}) \(([\s\S]*)\)$/.exec(part.trim());
    return m ? [{ id: m[1]!, name: m[2]!.trim() || m[1]! }] : [];
  });
}

async function subAccountToken(tools: HighLevelTools, userId: string, connectedAccountId: string, locationId: string): Promise<string> {
  const call = async (method: 'GET' | 'POST', path: string, body?: unknown) => {
    const res = await tools.proxyExecute({
      endpoint: `${API}${path}`,
      method,
      ...(body ? { body } : {}),
      parameters: [{ in: 'header', name: 'Version', value: '2021-07-28' }],
      connectedAccountId,
      userId,
    });
    // The answer can quote the request or hold the access itself: name the step only.
    if (res.status >= 400) throw new Error(`HighLevel ${method} ${path.split('/')[1]} answered ${res.status}`);
    return obj(res.data);
  };
  const companyId = str(obj((await call('GET', `/locations/${encodeURIComponent(locationId)}`)).location).companyId);
  if (!companyId) throw new Error('HighLevel named no agency for the sub-account');
  const token = str((await call('POST', '/oauth/locationToken', { companyId, locationId })).access_token);
  if (!token) throw new Error('HighLevel gave no access to the sub-account');
  return token;
}

/** The same tools, each call working on one sub-account. */
function toolsFor(tools: HighLevelTools, locationId: string, token: string): ComposioTools {
  const customConnectionData = {
    toolkitSlug: 'highlevel_location',
    authScheme: 'OAUTH2',
    val: { access_token: token, token_type: 'Bearer', extra_token_data: { locationId, userType: 'Location' } },
  };
  return { execute: (slug, body) => tools.execute(slug, { userId: body.userId, arguments: body.arguments, customConnectionData }) };
}

/** Reads the connection's sub-account for real, and returns the runner that works on it. `chosenId` is the owner's saved choice. */
export async function highLevelAccess(tools: HighLevelTools, userId: string, connectedAccountId: string, chosenId: string | null): Promise<HighLevelAccess> {
  const read = async (on: ComposioTools): Promise<{ subAccount: SubAccount | null; error: string }> => {
    const res = await on.execute(READ, { userId, connectedAccountId, arguments: {} });
    const data = obj(res.data);
    const location = obj(data.location ?? obj(data.data).location);
    const id = str(location.id);
    const error = [res.error, data.message].map(str).join(' ');
    return { subAccount: res.successful && id ? { id, name: str(location.name) || id } : null, error };
  };
  try {
    const first = await read(tools);
    if (first.subAccount) return { state: 'ready', subAccount: first.subAccount, choices: [], run: composioRunner(tools, userId, connectedAccountId) };
    if (/not active/i.test(first.error)) return { state: 'inactive' };
    const choices = installedSubAccounts(first.error);
    if (!choices.length) return { state: 'failed' };
    const chosen = choices.find((c) => c.id === chosenId);
    if (!chosen) return { state: 'choose', choices };
    const own = toolsFor(tools, chosen.id, await subAccountToken(tools, userId, connectedAccountId, chosen.id));
    const second = await read(own);
    if (second.subAccount?.id !== chosen.id) return { state: 'failed' };
    return { state: 'ready', subAccount: second.subAccount, choices, run: composioRunner(own, userId, connectedAccountId) };
  } catch (error) {
    // The SDK's own error can wrap HighLevel's answer.
    const texts = [error, (error as { cause?: unknown })?.cause].map((e) => (e instanceof Error ? e.message : ''));
    return { state: /not active/i.test(texts.join(' ')) ? 'inactive' : 'failed' };
  }
}
