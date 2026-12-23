import type { Hono } from 'hono';

const VERSION = '20261216_00';
const LOCATION = { id: 'loc-main', name: 'Northline Automation' };

/** The accounts "connected" in the preview, kept by Composio's user id (`<orgId>:crm`, `<orgId>:payments`). */
export function exampleAccounts() {
  let accounts: { id: string; user: string; config: string; since: string }[] = [];
  return {
    has: (user: string) => accounts.some((a) => a.user === user),
    add(user: string, config: string) {
      accounts = [...accounts.filter((a) => a.user !== user || a.config !== config), { id: `ca_${accounts.length}_${Date.now()}`, user, config, since: new Date().toISOString() }];
    },
    remove: (id: string) => void (accounts = accounts.filter((a) => a.id !== id)),
    list: (users: string[], configs: string[]) => accounts.filter((a) => users.includes(a.user) && configs.includes(a.config)),
  };
}
export type ExampleAccounts = ReturnType<typeof exampleAccounts>;

const TOOL_NAMES: Record<string, string> = { ac_gohighlevel: 'GoHighLevel', ac_hubspot: 'HubSpot', ac_salesforce: 'Salesforce', ac_stripe: 'Stripe' };

/** Answers the part of Composio's API the web app calls. `connectUrl` is the preview's own sign-in page. */
export function composioRoutes(app: Hono, accounts: ExampleAccounts, connectUrl: (tool: string, back: string) => string) {
  const any = '/api/:version{v3(?:\\.\\d+)?}';
  app.post(`${any}/connected_accounts/link`, async (c) => {
    const b = (await c.req.json()) as { auth_config_id: string; user_id: string; callback_url: string };
    const back = new URL(b.callback_url);
    // Connected once the person comes back: this path is the preview's own.
    const done = `/preview/connected?${new URLSearchParams({ user: b.user_id, config: b.auth_config_id, back: `${back.pathname}${back.search}` })}`;
    return c.json({ link_token: 'lk', connected_account_id: 'ca_new', expires_at: new Date(Date.now() + 600_000).toISOString(), redirect_url: connectUrl(TOOL_NAMES[b.auth_config_id] ?? 'This Tool', done) }, 201);
  });
  app.delete(`${any}/connected_accounts/:id`, (c) => {
    accounts.remove(c.req.param('id'));
    return c.json({ success: true });
  });
  app.get(`${any}/connected_accounts`, (c) => {
    const wanted = (k: string) => (c.req.queries(k) ?? []).flatMap((v) => v.split(','));
    const items = accounts.list(wanted('user_ids'), wanted('auth_config_ids')).map((a) => ({
      id: a.id, user_id: a.user, status: 'ACTIVE', status_reason: null, created_at: a.since, updated_at: a.since, is_disabled: false, test_request_endpoint: '', data: {}, params: {},
      toolkit: { slug: a.config.slice(3) },
      auth_config: { id: a.config, auth_scheme: 'OAUTH2', is_composio_managed: true, is_disabled: false },
    }));
    return c.json({ items, next_cursor: null, total_pages: 1 });
  });
  // GoHighLevel is read for real before it shows as connected.
  app.post(`${any}/tools/execute/proxy`, (c) => c.json({ status: 200, data: { location: { companyId: 'agency' }, access_token: 'preview' } }));
  app.post(`${any}/tools/execute/:slug`, (c) => c.json({ data: { location: LOCATION }, error: null, successful: true, log_id: 'l' }));
  app.get(`${any}/tools/:slug`, (c) => {
    const slug = c.req.param('slug');
    return c.json({
      slug, name: slug, description: '', human_description: '', version: VERSION, available_versions: [VERSION], tags: [], scopes: [], no_auth: false, is_deprecated: false,
      input_parameters: { type: 'object', properties: {} }, output_parameters: { type: 'object', properties: {} },
      toolkit: { slug: 'highlevel_location', name: 'HighLevel Location', logo: '' },
      deprecated: { available_versions: [VERSION], displayName: slug, is_deprecated: false, toolkit: { logo: '' }, version: VERSION },
    });
  });
}

/** The web app's settings for this stand-in, served at `url`. */
export const composioEnv = (url: string) => ({
  COMPOSIO_API_KEY: 'preview',
  COMPOSIO_BASE_URL: url,
  COMPOSIO_ALLOW_INSECURE_HTTP: '1',
  COMPOSIO_TOOLKIT_VERSION_HIGHLEVEL_LOCATION: VERSION,
  ...Object.fromEntries(Object.keys(TOOL_NAMES).map((id) => [`COMPOSIO_AUTH_CONFIG_${id.slice(3).toUpperCase()}`, id])),
});
