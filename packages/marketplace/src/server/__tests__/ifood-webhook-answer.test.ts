import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { WireRoute } from "@12-apps/wiring";

import type { MarketplaceAdapter, MarketplaceCredentials } from "../../core/adapter";
import type { MarketplaceEngine } from "../../core/engine";
import { TENANT, createHarness, ifoodPlaced, type Harness } from "../../__tests__/harness";
import { createIfoodAdapter } from "../../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../../ifood/en-US";
import { createApiMarketplace } from "..";
import { MARKETPLACE_SERVER_COPY_EN_US } from "../en-US";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness (`createHarness`) inside the case; nothing is shared. */

/**
 * FUT-5984, ADOPTING.md §12 cases W1-W3 and K1-K5: iFood is answered
 * `202 Accepted` once the delivery's inbox row is written, other marketplaces
 * keep their 200; iFood's presence heartbeat (`KEEPALIVE`, every 30 s, naming
 * no merchant) is answered 202 on the app's address after its signature is
 * checked against the app's own key, with no statement and no inbox row.
 */

const APP: MarketplaceCredentials = { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null };
const KEEPALIVE = { code: "KEEPALIVE", fullCode: "KEEPALIVE", id: "a38ba215-f949-4b2c-982a-0582a9d0c10e" };

function routeOf(engine: MarketplaceEngine, path: string): WireRoute<unknown> {
  const api = createApiMarketplace({
    engine,
    copy: MARKETPLACE_SERVER_COPY_EN_US,
    tenantBySlug: async (slug) => (slug === "loja" ? TENANT : null),
    logger: { info: () => undefined, warn: () => undefined, error: () => undefined },
  });
  return api.routes.find((route) => route.path === path) as WireRoute<unknown>;
}

function post(engine: MarketplaceEngine, path: string, params: Record<string, string>, payload: unknown, key: string | null) {
  const raw = JSON.stringify(payload);
  const headers: Record<string, string> = key === null ? {} : { "x-ifood-signature": createHmac("sha256", key).update(raw, "utf8").digest("hex") };
  return routeOf(engine, path).handle({
    actor: undefined,
    params,
    query: {},
    request: new Request("https://host.test/hook", { method: "POST", body: raw, headers }),
  });
}

const perStore = (h: Harness, payload: unknown, key: string | null, provider = "IFOOD") =>
  post(h.engine, "/webhooks/marketplace/:tenantSlug/:provider", { tenantSlug: "loja", provider }, payload, key);

/** The engine with every statement-backed lookup made to throw: a KEEPALIVE must touch none of them. */
function noLookups(h: Harness): MarketplaceEngine {
  const fail = () => {
    throw new Error("a KEEPALIVE looked something up");
  };
  return { ...h.engine, tenantFor: fail, target: fail, deliver: fail } as MarketplaceEngine;
}

/** A second marketplace that states no answer status of its own: iFood's shapes under another id. */
function otherAdapter(): MarketplaceAdapter {
  const ifood = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
  const { webhookAnswerStatus: _dropped, ...capabilities } = { ...ifood.capabilities, webhookAnswerStatus: undefined };
  return {
    ...ifood,
    provider: "OTHER",
    capabilities,
    normalize: (payload) => {
      const event = ifood.normalize(payload);
      return event && { ...event, provider: "OTHER" };
    },
  };
}

describe("an iFood event is answered 202 once recorded", () => {
  it("[W1] per-store address: 202, the outcome in the body, the row written", async () => {
    const h = createHarness();
    await h.connect("IFOOD", { webhookSecret: "hook" });

    const answer = await perStore(h, ifoodPlaced("ext-1"), "hook");

    expect(answer).toEqual({ status: 202, body: { received: true, outcome: "ingested" } });
    expect(h.memory.tables.marketplaceInboxEvent.rows).toHaveLength(1);
  });

  it("[W1] a redelivery is 202 too", async () => {
    const h = createHarness();
    await h.connect("IFOOD", { webhookSecret: "hook" });
    await perStore(h, ifoodPlaced("ext-1"), "hook");

    expect(await perStore(h, ifoodPlaced("ext-1"), "hook")).toEqual({ status: 202, body: { received: true, outcome: "duplicate" } });
  });

  it("[W2] a marketplace that states no answer status keeps 200", async () => {
    const h = createHarness({ adapters: [createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US }), otherAdapter()] });
    await h.connect("OTHER", { webhookSecret: "hook" });

    const answer = await perStore(h, { ...ifoodPlaced("ext-1"), merchantId: "merchant-OTHER" }, "hook", "OTHER");

    expect(answer).toEqual({ status: 200, body: { received: true, outcome: "ingested" } });
  });

  it("[W3] refusals are unchanged: a bad signature is still 401", async () => {
    const h = createHarness();
    await h.connect("IFOOD", { webhookSecret: "hook" });

    expect(await perStore(h, ifoodPlaced("ext-1"), "wrong")).toEqual({ status: 401, body: { error: "unauthorized" } });
  });
});

describe("iFood's presence heartbeat (KEEPALIVE)", () => {
  const appAddress = (engine: MarketplaceEngine, payload: unknown, key: string | null) =>
    post(engine, "/webhooks/marketplace/:provider", { provider: "IFOOD" }, payload, key);

  it("[K1] on the app's address, signed by the app: 202 with no lookup and nothing recorded", async () => {
    const h = createHarness({ appCredentials: () => APP });

    const answer = await appAddress(noLookups(h), KEEPALIVE, APP.clientSecret);

    expect(answer.status).toBe(202);
    expect(h.memory.tables.marketplaceInboxEvent.rows).toHaveLength(0);
  });

  it("[K2] unsigned, or signed by another key: 401", async () => {
    const h = createHarness({ appCredentials: () => APP });

    expect((await appAddress(noLookups(h), KEEPALIVE, null)).status).toBe(401);
    expect((await appAddress(noLookups(h), KEEPALIVE, "not-the-app")).status).toBe(401);
  });

  it("[K2] no app configured: 401", async () => {
    const h = createHarness();
    expect((await appAddress(noLookups(h), KEEPALIVE, APP.clientSecret)).status).toBe(401);
  });

  it("[K3] the per-merchant mode: 202 naming every merchant it asked about online", async () => {
    const h = createHarness({ appCredentials: () => APP });
    const ids = ["cad65e8f-6fc6-438a-b159-e64a902a6b9a", "438a5e8f-6fc6-438a-b159-e64a902a6879"];

    const answer = await appAddress(noLookups(h), { ...KEEPALIVE, merchantIds: ids }, APP.clientSecret);

    expect(answer).toEqual({ status: 202, body: { merchantIds: ids } });
  });

  it("[K4] on a store's own address, signed by its key: 202 and nothing recorded", async () => {
    const h = createHarness();
    await h.connect("IFOOD", { webhookSecret: "hook" });

    expect((await perStore(h, KEEPALIVE, "hook")).status).toBe(202);
    expect((await perStore(h, KEEPALIVE, "wrong")).status).toBe(401);
    expect(h.memory.tables.marketplaceInboxEvent.rows).toHaveLength(0);
  });
});
