import { describe, expect, it } from "vitest";
import {
  type ComposioAccounts,
  composioFromEnv,
  connectionStates,
  connectLink,
  crmStates,
  crmUserId,
  disconnect,
  isProvider,
  paymentsUserId,
  schedulingUserId,
} from "@/lib/server/connections";

type Account = Awaited<ReturnType<ComposioAccounts["list"]>>["items"][number];

/** Composio's connected-accounts API in memory, every call recorded. */
function fakeAccounts(items: Account[] = [], fail = false) {
  const calls: unknown[][] = [];
  const accounts: ComposioAccounts = {
    async list(query) {
      calls.push(["list", query]);
      if (fail) throw new Error("network down");
      return {
        items: items.filter(
          (a) => query.authConfigIds.includes(a.authConfig.id) && query.userIds.includes(a.id.split("|")[0]!),
        ),
      };
    },
    async link(userId, authConfigId, options) {
      calls.push(["link", userId, authConfigId, options]);
      return { redirectUrl: `https://connect.example/${authConfigId}` };
    },
    async delete(id) {
      calls.push(["delete", id]);
      return {};
    },
  };
  return { accounts, calls };
}

const ENV = {
  COMPOSIO_API_KEY: "operator-key",
  COMPOSIO_AUTH_CONFIG_HUBSPOT: "ac_hub",
  COMPOSIO_AUTH_CONFIG_GOHIGHLEVEL: "ac_ghl",
};

const account = (orgId: string, configId: string, status: string): Account => ({
  id: `${crmUserId(orgId)}|${configId}|${status}`,
  status,
  authConfig: { id: configId },
  createdAt: "2026-12-01T10:00:00Z",
});

describe("composioFromEnv", () => {
  it("has no client and every CRM unavailable without the operator key", async () => {
    const setup = composioFromEnv({ COMPOSIO_AUTH_CONFIG_HUBSPOT: "ac_hub" });
    expect(setup.accounts).toBeNull();
    const { states } = await crmStates(setup, "org1");
    expect(states.map((s) => s.state)).toEqual(["unavailable", "unavailable", "unavailable"]);
  });

  it("passes only the key to the client maker and keeps the auth config ids", () => {
    const keys: string[] = [];
    const setup = composioFromEnv(ENV, (key) => {
      keys.push(key);
      return fakeAccounts().accounts;
    });
    expect(keys).toEqual(["operator-key"]);
    expect(setup.authConfigs).toEqual({ hubspot: "ac_hub", gohighlevel: "ac_ghl" });
  });
});

describe("crmStates", () => {
  it("lists the organisation's CRM accounts and marks providers without an auth config unavailable", async () => {
    const fake = fakeAccounts([
      account("org1", "ac_hub", "ACTIVE"),
      account("org2", "ac_ghl", "ACTIVE"),
      account("org1", "ac_ghl", "EXPIRED"),
    ]);
    const setup = composioFromEnv(ENV, () => fake.accounts);
    const { states, error } = await crmStates(setup, "org1");
    expect(error).toBeUndefined();
    expect(states).toEqual([
      expect.objectContaining({ provider: "gohighlevel", state: "needs-attention", status: "EXPIRED" }),
      expect.objectContaining({ provider: "hubspot", state: "connected", since: "2026-12-01T10:00:00Z" }),
      { provider: "salesforce", state: "unavailable" },
    ]);
    expect(fake.calls[0]).toEqual(["list", { userIds: ["org1:crm"], authConfigIds: ["ac_ghl", "ac_hub"] }]);
  });

  it("treats a sign-in that was started but not finished as not connected", async () => {
    const fake = fakeAccounts([account("org1", "ac_hub", "INITIATED")]);
    const { states } = await crmStates(composioFromEnv(ENV, () => fake.accounts), "org1");
    expect(states[1]).toEqual({ provider: "hubspot", state: "not-connected" });
  });

  it("says so when Composio cannot be reached, without failing the page", async () => {
    const fake = fakeAccounts([], true);
    const { states, error } = await crmStates(composioFromEnv(ENV, () => fake.accounts), "org1");
    expect(error).toMatch(/Couldn't reach/);
    expect(states.map((s) => s.state)).toEqual(["not-connected", "not-connected", "unavailable"]);
  });
});

describe("Salesforce", () => {
  const SF_ENV = { ...ENV, COMPOSIO_AUTH_CONFIG_SALESFORCE: "ac_sf" };

  it("connects under <orgId>:crm once the server has its auth config", async () => {
    const fake = fakeAccounts();
    const setup = composioFromEnv(SF_ENV, () => fake.accounts);
    expect((await crmStates(setup, "org1")).states[2]).toEqual({ provider: "salesforce", state: "not-connected" });
    expect(await connectLink(setup, "org1", "salesforce", "https://app.example.com/app/connections")).toBe("https://connect.example/ac_sf");
    expect(fake.calls.at(-1)).toEqual(["link", "org1:crm", "ac_sf", { callbackUrl: "https://app.example.com/app/connections" }]);
  });

  it.each(["EXPIRED", "REVOKED", "FAILED", "INACTIVE"])("asks for a reconnect when the sign-in is %s", async (status) => {
    const fake = fakeAccounts([account("org1", "ac_sf", status)]);
    const { states } = await crmStates(composioFromEnv(SF_ENV, () => fake.accounts), "org1");
    expect(states[2]).toMatchObject({ provider: "salesforce", state: "needs-attention", status });
  });
});

describe("connectLink", () => {
  it("makes a Connect Link for <orgId>:crm with the callback", async () => {
    const fake = fakeAccounts();
    const url = await connectLink(composioFromEnv(ENV, () => fake.accounts), "org1", "hubspot", "https://app.example.com/app/connections");
    expect(url).toBe("https://connect.example/ac_hub");
    expect(fake.calls).toEqual([["link", "org1:crm", "ac_hub", { callbackUrl: "https://app.example.com/app/connections" }]]);
  });

  it("refuses a provider this server has not set up", async () => {
    const fake = fakeAccounts();
    await expect(connectLink(composioFromEnv(ENV, () => fake.accounts), "org1", "salesforce", "https://x.example")).rejects.toThrow(
      /not set up on this server/,
    );
    expect(fake.calls).toEqual([]);
  });
});

describe("disconnect", () => {
  it("deletes only the organisation's accounts for that CRM", async () => {
    const fake = fakeAccounts([account("org1", "ac_hub", "ACTIVE"), account("org2", "ac_hub", "ACTIVE")]);
    await disconnect(composioFromEnv(ENV, () => fake.accounts), "org1", "hubspot");
    expect(fake.calls.filter((c) => c[0] === "delete")).toEqual([["delete", "org1:crm|ac_hub|ACTIVE"]]);
  });
});

describe("payments", () => {
  const PAY_ENV = { ...ENV, COMPOSIO_AUTH_CONFIG_STRIPE: "ac_stripe" };
  const payAccount = (orgId: string, status: string): Account => ({
    id: `${paymentsUserId(orgId)}|ac_stripe|${status}`,
    status,
    authConfig: { id: "ac_stripe" },
    createdAt: "2026-12-02T10:00:00Z",
  });

  it("reads Stripe under <orgId>:payments, apart from the CRM accounts", async () => {
    const fake = fakeAccounts([payAccount("org1", "ACTIVE"), payAccount("org2", "ACTIVE")]);
    const setup = composioFromEnv(PAY_ENV, () => fake.accounts);
    expect(setup.authConfigs.stripe).toBe("ac_stripe");
    const { states } = await connectionStates(setup, "org1", "payments");
    expect(states).toEqual([expect.objectContaining({ provider: "stripe", state: "connected", accountId: "org1:payments|ac_stripe|ACTIVE" })]);
    expect(fake.calls[0]).toEqual(["list", { userIds: ["org1:payments"], authConfigIds: ["ac_stripe"] }]);
    const crm = await crmStates(setup, "org1");
    expect(crm.states.map((s) => s.provider)).toEqual(["gohighlevel", "hubspot", "salesforce"]);
  });

  it("is unavailable until the server has a Stripe auth config", async () => {
    const { states } = await connectionStates(composioFromEnv(ENV, () => fakeAccounts().accounts), "org1", "payments");
    expect(states).toEqual([{ provider: "stripe", state: "unavailable" }]);
  });

  it("links and disconnects Stripe on the payments user id", async () => {
    const fake = fakeAccounts([payAccount("org1", "ACTIVE"), payAccount("org2", "ACTIVE")]);
    const setup = composioFromEnv(PAY_ENV, () => fake.accounts);
    await connectLink(setup, "org1", "stripe", "https://app.example.com/app/connections");
    await disconnect(setup, "org1", "stripe");
    expect(fake.calls.filter((c) => c[0] !== "list")).toEqual([
      ["link", "org1:payments", "ac_stripe", { callbackUrl: "https://app.example.com/app/connections" }],
      ["delete", "org1:payments|ac_stripe|ACTIVE"],
    ]);
  });
});

describe("booking tools", () => {
  const ZOHO_ENV = { ...ENV, COMPOSIO_AUTH_CONFIG_ZOHO_BOOKINGS: "ac_zoho" };
  const zohoAccount = (orgId: string, status: string): Account => ({
    id: `${schedulingUserId(orgId)}|ac_zoho|${status}`,
    status,
    authConfig: { id: "ac_zoho" },
    createdAt: "2026-12-03T10:00:00Z",
  });

  it("reads Zoho Bookings under <orgId>:scheduling, apart from CRM and payments", async () => {
    const fake = fakeAccounts([zohoAccount("org1", "ACTIVE"), zohoAccount("org2", "ACTIVE")]);
    const setup = composioFromEnv(ZOHO_ENV, () => fake.accounts);
    expect(setup.authConfigs.zoho_bookings).toBe("ac_zoho");
    expect(isProvider("zoho_bookings")).toBe(true);
    const { states } = await connectionStates(setup, "org1", "scheduling");
    expect(states).toEqual([
      { provider: "acuity_scheduling", state: "unavailable" },
      expect.objectContaining({ provider: "zoho_bookings", state: "connected", accountId: "org1:scheduling|ac_zoho|ACTIVE" }),
    ]);
    expect(fake.calls[0]).toEqual(["list", { userIds: ["org1:scheduling"], authConfigIds: ["ac_zoho"] }]);
    const pay = await connectionStates(setup, "org1", "payments");
    expect(pay.states.map((s) => s.provider)).toEqual(["stripe"]);
  });

  it("is unavailable until the server has a Zoho Bookings auth config", async () => {
    const { states } = await connectionStates(composioFromEnv(ENV, () => fakeAccounts().accounts), "org1", "scheduling");
    expect(states).toEqual([
      { provider: "acuity_scheduling", state: "unavailable" },
      { provider: "zoho_bookings", state: "unavailable" },
    ]);
  });

  it("links and disconnects Zoho Bookings on the scheduling user id", async () => {
    const fake = fakeAccounts([zohoAccount("org1", "ACTIVE"), zohoAccount("org2", "ACTIVE")]);
    const setup = composioFromEnv(ZOHO_ENV, () => fake.accounts);
    await connectLink(setup, "org1", "zoho_bookings", "https://app.example.com/app/connections");
    await disconnect(setup, "org1", "zoho_bookings");
    expect(fake.calls.filter((c) => c[0] !== "list")).toEqual([
      ["link", "org1:scheduling", "ac_zoho", { callbackUrl: "https://app.example.com/app/connections" }],
      ["delete", "org1:scheduling|ac_zoho|ACTIVE"],
    ]);
  });
});

describe("Acuity", () => {
  it("connects under <orgId>:scheduling beside Zoho, each with its own auth config", async () => {
    const env = { ...ENV, COMPOSIO_AUTH_CONFIG_ACUITY_SCHEDULING: "ac_acuity", COMPOSIO_AUTH_CONFIG_ZOHO_BOOKINGS: "ac_zoho" };
    const fake = fakeAccounts([
      { id: "org1:scheduling|ac_acuity|ACTIVE", status: "ACTIVE", authConfig: { id: "ac_acuity" }, createdAt: "2026-12-04T10:00:00Z" },
    ]);
    const setup = composioFromEnv(env, () => fake.accounts);
    const { states } = await connectionStates(setup, "org1", "scheduling");
    expect(states.map((s) => [s.provider, s.state])).toEqual([
      ["acuity_scheduling", "connected"],
      ["zoho_bookings", "not-connected"],
    ]);
    expect(fake.calls[0]).toEqual(["list", { userIds: ["org1:scheduling"], authConfigIds: ["ac_acuity", "ac_zoho"] }]);
    await connectLink(setup, "org1", "acuity_scheduling", "https://app.example.com/app/connections");
    expect(fake.calls.at(-1)).toEqual(["link", "org1:scheduling", "ac_acuity", { callbackUrl: "https://app.example.com/app/connections" }]);
  });
});
