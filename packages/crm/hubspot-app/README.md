# Prepwon HubSpot app

The HubSpot app reps approve when they connect HubSpot. Composio holds its client id and secret in the auth config named by `COMPOSIO_AUTH_CONFIG_HUBSPOT`.

It asks for contacts and contact fields only. A new permission goes in `src/app/app-hsmeta.json` and in the `scopes` of that Composio auth config: HubSpot refuses a sign-in that asks for a scope the app does not list.

From this folder, with `HUBSPOT_ACCOUNT_ID`, `HUBSPOT_PERSONAL_ACCESS_KEY` and `USE_ENVIRONMENT_HUBSPOT_CONFIG=true` set (`npx` runs `@hubspot/cli`):

```bash
npx -p @hubspot/cli hs project validate --use-env
npx -p @hubspot/cli hs project upload --use-env
```

The install page shows prepwon.com because of a `hubspot-developer-verification` TXT record on that domain. HubSpot rechecks it, so keep the record.
