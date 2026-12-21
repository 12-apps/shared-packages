import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { WireRoute } from "@12-apps/wiring";

import type { MarketplaceAdapter } from "../../core/adapter";
import type { MarketplaceEngine } from "../../core/engine";
import { parseJsonSafeIntegers } from "../../core/json-safe-integers";
import { TENANT, createHarness, ifoodPlaced, type Harness } from "../../__tests__/harness";
import { createIfoodAdapter } from "../../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../../ifood/en-US";
import { createApiMarketplace } from "..";
import { MARKETPLACE_SERVER_COPY_EN_US } from "../en-US";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness (`createHarness`) inside the case; nothing is shared. */

/**
 * FUT-7702: a marketplace that wants its own body in every 2xx answer to a
 * delivery (99Food: `{"errno":0,"errmsg":"ok"}`, a duplicate included) and
 * its own reading of the raw body (64-bit ids kept exact) states both on its
 * adapter; one that states neither is answered and parsed as before.
 */

const ANSWER = { errno: 0, errmsg: "ok" } as const;

/** iFood's shapes under another id, stating an answer body and a bigint-safe parse. */
function answeringAdapter(): MarketplaceAdapter {
  const ifood = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
  return {
    ...ifood,
    provider: "ANSWERED",
    capabilities: { ...ifood.capabilities, webhookAnswerStatus: 200, webhookAnswerBody: ANSWER },
    parseDelivery: parseJsonSafeIntegers,
    normalize: (payload) => {
      const event = ifood.normalize(payload);
      return event && { ...event, provider: "ANSWERED" };
    },
  };
}

function harness(): Harness {
  return createHarness({ adapters: [createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US }), answeringAdapter()] });
}

function routeOf(engine: MarketplaceEngine): WireRoute<unknown> {
  const api = createApiMarketplace({
    engine,
    copy: MARKETPLACE_SERVER_COPY_EN_US,
    tenantBySlug: async (slug) => (slug === "loja" ? TENANT : null),
    logger: { info: () => undefined, warn: () => undefined, error: () => undefined },
  });
  return api.routes.find((route) => route.path === "/webhooks/marketplace/:tenantSlug/:provider") as WireRoute<unknown>;
}

function post(h: Harness, provider: string, raw: string, key = "hook") {
  return routeOf(h.engine).handle({
    actor: undefined,
    params: { tenantSlug: "loja", provider },
    query: {},
    request: new Request("https://host.test/hook", {
      method: "POST",
      body: raw,
      headers: { "x-ifood-signature": createHmac("sha256", key).update(raw, "utf8").digest("hex") },
    }),
  });
}

const placed = (orderId: string) => JSON.stringify({ ...ifoodPlaced(orderId), merchantId: "merchant-ANSWERED" });

describe("an adapter's own answer body", () => {
  it("[T8] a recorded delivery is answered with the adapter's body", async () => {
    const h = harness();
    await h.connect("ANSWERED", { webhookSecret: "hook" });

    expect(await post(h, "ANSWERED", placed("ext-1"))).toEqual({ status: 200, body: ANSWER });
    expect(h.memory.tables.marketplaceInboxEvent.rows).toHaveLength(1);
  });

  it("[T9] a duplicate gets the same body", async () => {
    const h = harness();
    await h.connect("ANSWERED", { webhookSecret: "hook" });

    await post(h, "ANSWERED", placed("ext-1"));
    expect(await post(h, "ANSWERED", placed("ext-1"))).toEqual({ status: 200, body: ANSWER });
    expect(h.memory.tables.marketplaceInboxEvent.rows).toHaveLength(1);
  });

  it("an unrecognized payload is answered with it too", async () => {
    const h = harness();
    await h.connect("ANSWERED", { webhookSecret: "hook" });

    expect(await post(h, "ANSWERED", JSON.stringify({ hello: "world" }))).toEqual({ status: 200, body: ANSWER });
  });

  it("refusals keep the engine's own body: a bad signature is still 401", async () => {
    const h = harness();
    await h.connect("ANSWERED", { webhookSecret: "hook" });

    const answer = await post(h, "ANSWERED", placed("ext-1"), "wrong");
    expect(answer).toMatchObject({ status: 401 });
    expect(answer).not.toEqual({ status: 401, body: ANSWER });
  });

  it("[T10] an adapter stating none is answered as before", async () => {
    const h = harness();
    await h.connect("IFOOD", { webhookSecret: "hook" });

    expect(await post(h, "IFOOD", JSON.stringify(ifoodPlaced("ext-1")))).toEqual({
      status: 202,
      body: { received: true, outcome: "ingested" },
    });
  });
});

describe("an adapter's own parse", () => {
  it("a 19-digit order id travels whole to the stored order", async () => {
    const h = harness();
    await h.connect("ANSWERED", { webhookSecret: "hook" });
    const raw = placed("PLACEHOLDER").replace('"orderId":"PLACEHOLDER"', '"orderId":5764607523034234881');

    expect(await post(h, "ANSWERED", raw)).toEqual({ status: 200, body: ANSWER });
    const [row] = h.memory.tables.marketplaceInboxEvent.rows as { externalOrderId?: string }[];
    expect(row?.externalOrderId).toBe("5764607523034234881");
  });

  it("[T11] an unreadable body is still a 400, before anything is recorded", async () => {
    const h = harness();
    await h.connect("ANSWERED", { webhookSecret: "hook" });

    expect(await post(h, "ANSWERED", "{not json")).toMatchObject({ status: 400 });
    expect(h.memory.tables.marketplaceInboxEvent.rows).toEqual([]);
  });
});
