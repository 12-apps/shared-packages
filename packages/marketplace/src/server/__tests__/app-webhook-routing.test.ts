import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { WireRoute } from "@12-apps/wiring";

import type { MarketplaceCredentials } from "../../core/adapter";
import { TENANT, createHarness, ifoodPlaced, scriptedHttp, type Harness } from "../../__tests__/harness";
import { createApiMarketplace } from "..";
import { MARKETPLACE_SERVER_COPY_EN_US } from "../en-US";

/**
 * Who a delivery belongs to (FUT-5613 review, B1 and B3): the app's single
 * address routes by merchant id, so one merchant is one live connection, and
 * an ambiguous or unknown merchant is refused; a linked store's per-store
 * address verifies with the app's key, which defaults to its client secret,
 * and never accepts an unsigned delivery.
 */

const APP: MarketplaceCredentials = { clientId: "app-id", clientSecret: "app-secret", webhookSecret: "app-hook" };
const B = "tenant-B";

function ifoodHttp(merchants: () => { id: string; name: string }[] = () => [{ id: "merchant-IFOOD", name: "Loja" }]) {
  return scriptedHttp((request) => {
    if (request.url.includes("/oauth/userCode")) {
      const code = { userCode: "U", authorizationCodeVerifier: "v", verificationUrl: "https://p/x", expiresIn: 600 };
      return { status: 200, body: JSON.stringify(code) };
    }
    if (request.url.includes("/oauth/token")) {
      return { status: 200, body: JSON.stringify({ accessToken: "a", expiresIn: 21600, refreshToken: "r" }) };
    }
    return { status: 200, body: JSON.stringify(merchants()) };
  });
}

async function link(h: Harness, clientId: string) {
  await h.engine.startLink({ clientId, provider: "IFOOD" });
  return h.engine.finishLink({ clientId, provider: "IFOOD", authorizationCode: "C", actorId: null, enabled: true });
}

function routeOf(h: Harness, path: string): WireRoute<unknown> {
  const api = createApiMarketplace({
    engine: h.engine,
    copy: MARKETPLACE_SERVER_COPY_EN_US,
    tenantBySlug: async (slug) => (slug === "loja" ? TENANT : null),
    logger: { info: () => undefined, warn: () => undefined, error: () => undefined },
  });
  return api.routes.find((route) => route.path === path) as WireRoute<unknown>;
}

function post(h: Harness, path: string, params: Record<string, string>, payload: unknown, key: string | null) {
  const raw = JSON.stringify(payload);
  const headers: Record<string, string> = key === null ? {} : { "x-ifood-signature": createHmac("sha256", key).update(raw, "utf8").digest("hex") };
  return routeOf(h, path).handle({
    actor: undefined,
    params,
    query: {},
    request: new Request("https://host.test/hook", { method: "POST", body: raw, headers }),
  });
}

const appPost = (h: Harness, payload: unknown, key: string | null = APP.webhookSecret) =>
  post(h, "/webhooks/marketplace/:provider", { provider: "IFOOD" }, payload, key);

describe("the app's address routes a delivery to exactly one store", () => {
  it("refuses another store's ordinary save of a merchant a linked store holds, so the linked store keeps its orders", async () => {
    const h = createHarness({ codeLinking: true, http: ifoodHttp(), appCredentials: () => APP });
    await h.engine.saveIntegration({
      clientId: B,
      provider: "IFOOD",
      externalMerchantId: "m-B",
      enabled: true,
      credentials: { clientId: "b", clientSecret: "b", webhookSecret: "b-hook" },
    });
    expect(await link(h, TENANT)).toMatchObject({ kind: "linked", integration: { externalMerchantId: "merchant-IFOOD" } });

    await expect(h.engine.saveIntegration({ clientId: B, provider: "IFOOD", externalMerchantId: "merchant-IFOOD" })).rejects.toMatchObject({
      code: "MERCHANT_TAKEN",
      path: ["externalMerchantId"],
    });

    expect(await h.engine.tenantFor("IFOOD", "merchant-IFOOD")).toBe(TENANT);
    expect(await appPost(h, ifoodPlaced("ext-1"))).toEqual({ status: 202, body: { received: true, outcome: "ingested" } });
    expect(h.created.map((order) => order.clientId)).toEqual([TENANT]);
  });

  it("refuses a linked store's ordinary save of another linked store's merchant: the order never becomes its pedido", async () => {
    let merchants: { id: string; name: string }[] = [];
    const h = createHarness({ codeLinking: true, http: ifoodHttp(() => merchants), appCredentials: () => APP });
    expect(await link(h, B)).toMatchObject({ integration: { externalMerchantId: null } });
    merchants = [{ id: "merchant-IFOOD", name: "Loja" }];
    expect(await link(h, TENANT)).toMatchObject({ integration: { externalMerchantId: "merchant-IFOOD" } });

    await expect(h.engine.saveIntegration({ clientId: B, provider: "IFOOD", externalMerchantId: "merchant-IFOOD" })).rejects.toMatchObject({
      code: "MERCHANT_TAKEN",
    });

    expect((await appPost(h, ifoodPlaced("ext-1"))).status).toBe(202);
    expect(h.created.map((order) => order.clientId)).toEqual([TENANT]);
  });

  it("never picks a store for a merchant two live connections hold (a host's rows from before the index): recorded with none", async () => {
    const h = createHarness({ codeLinking: true, http: ifoodHttp(), appCredentials: () => APP });
    await link(h, TENANT);
    const holder = h.memory.tables.marketplaceIntegration.rows[0]!;
    // A second live row with the same merchant, as a host's older data may hold it.
    h.memory.tables.marketplaceIntegration.rows.push({ ...holder, id: "legacy", clientId: B });

    expect(await h.engine.tenantFor("IFOOD", "merchant-IFOOD")).toBeNull();
    // App-signed, so genuine (FUT-6363): answered as recorded, attributed to nobody, never a pedido.
    expect(await appPost(h, ifoodPlaced("ext-1"))).toEqual({ status: 202, body: { received: true, outcome: "ignored" } });
    expect(h.created).toEqual([]);
    expect(h.memory.tables.marketplaceInboxEvent.rows.map((row) => row.clientId ?? null)).toEqual([null]);
  });
});

describe("a linked store's per-store address", () => {
  const perStore = (h: Harness, payload: unknown, key: string | null) =>
    post(h, "/webhooks/marketplace/:tenantSlug/:provider", { tenantSlug: "loja", provider: "IFOOD" }, payload, key);

  it("refuses an unsigned delivery when the app names no webhook key, and verifies with the client secret instead", async () => {
    for (const webhookSecret of [null, ""]) {
      const h = createHarness({ codeLinking: true, http: ifoodHttp(), appCredentials: () => ({ ...APP, webhookSecret }) });
      expect(await link(h, TENANT)).toMatchObject({ kind: "linked" });

      expect((await perStore(h, ifoodPlaced("forged-1"), null)).status).toBe(401);
      expect(h.created).toEqual([]);

      expect(await perStore(h, ifoodPlaced("ext-1"), APP.clientSecret)).toMatchObject({ status: 202, body: { outcome: "ingested" } });
      expect((await appPost(h, ifoodPlaced("ext-2"), APP.clientSecret)).status).toBe(202);
      expect(h.created.map((order) => order.clientId)).toEqual([TENANT, TENANT]);
    }
  });
});

/**
 * FUT-6363: the marketplace signs EVERY delivery to the app's address with the
 * app's key (here its client secret), whichever way the store's own connection
 * authenticates. A KEEPALIVE was checked against the app and passed; an order
 * event was checked against the store's key and refused.
 */
describe("the app's address verifies every delivery with the app's key", () => {
  const CLIENT_SECRET_ONLY: MarketplaceCredentials = { ...APP, webhookSecret: null };
  const sign = (key: string, raw: string) => createHmac("sha256", key).update(raw, "utf8").digest("hex");
  const rawPost = (h: Harness, raw: string, signature: string | null) =>
    routeOf(h, "/webhooks/marketplace/:provider").handle({
      actor: undefined,
      params: { provider: "IFOOD" },
      query: {},
      request: new Request("https://host.test/hook", {
        method: "POST",
        body: raw,
        headers: signature === null ? {} : { "x-ifood-signature": signature },
      }),
    });

  async function credentialsStore(webhookSecret: string | null) {
    const h = createHarness({ codeLinking: true, http: ifoodHttp(), appCredentials: () => CLIENT_SECRET_ONLY });
    await h.engine.saveIntegration({
      clientId: TENANT,
      provider: "IFOOD",
      externalMerchantId: "merchant-IFOOD",
      enabled: true,
      credentials: { clientId: "store-id", clientSecret: "store-secret", webhookSecret },
    });
    return h;
  }

  it("ingests a PLACED signed with the app's client secret for a store connected through the credentials form", async () => {
    for (const storeKey of [null, "store-own-hook"]) {
      const h = await credentialsStore(storeKey);
      // Compact and spaced bodies: the HMAC is over the bytes as they arrived.
      for (const [id, raw] of [
        ["ext-1", JSON.stringify(ifoodPlaced("ext-1"))],
        ["ext-2", JSON.stringify(ifoodPlaced("ext-2"), null, 1)],
      ] as const) {
        expect(await rawPost(h, raw, sign(APP.clientSecret, raw))).toEqual({ status: 202, body: { received: true, outcome: "ingested" } });
        expect(h.created.at(-1)?.order.externalOrderId).toBe(id);
        expect(h.created.at(-1)?.clientId).toBe(TENANT);
      }
      expect(h.created).toHaveLength(2);
    }
  });

  it("still accepts the store's own key once the store is found", async () => {
    const h = await credentialsStore("store-own-hook");
    expect((await appPost(h, ifoodPlaced("ext-1"), "store-own-hook")).status).toBe(202);
    expect(h.created.map((order) => order.clientId)).toEqual([TENANT]);
  });

  it("refuses an unsigned, a mis-signed, a truncated and a body-altered delivery, and ingests nothing", async () => {
    const h = await credentialsStore(null);
    const raw = JSON.stringify(ifoodPlaced("ext-1"));
    const good = sign(APP.clientSecret, raw);
    expect((await rawPost(h, raw, null)).status).toBe(401);
    expect((await rawPost(h, raw, sign("someone-else", raw))).status).toBe(401);
    expect((await rawPost(h, raw, good.slice(0, -2))).status).toBe(401);
    expect((await rawPost(h, `${raw} `, good)).status).toBe(401);
    expect(h.created).toEqual([]);
    expect(h.memory.tables.marketplaceInboxEvent.rows).toEqual([]);
    // Hex is read case-insensitively: the same signature in capitals is the same proof.
    expect((await rawPost(h, raw, good.toUpperCase())).status).toBe(202);
  });

  it("records an app-signed PLACED whose merchant no store holds and answers 202; an unsigned one stays 401", async () => {
    const h = createHarness({ codeLinking: true, http: ifoodHttp(), appCredentials: () => CLIENT_SECRET_ONLY });
    const raw = JSON.stringify(ifoodPlaced("ext-1"));
    expect((await rawPost(h, raw, null)).status).toBe(401);
    expect(h.memory.tables.marketplaceInboxEvent.rows).toEqual([]);

    expect(await rawPost(h, raw, sign(APP.clientSecret, raw))).toEqual({ status: 202, body: { received: true, outcome: "ignored" } });
    expect(h.created).toEqual([]);
    expect(h.memory.tables.marketplaceInboxEvent.rows).toHaveLength(1);
  });

  it("answers 401 and stores nothing when the store is found but its connection will not open, so the order is redelivered", async () => {
    const h = await credentialsStore(null);
    h.memory.tables.marketplaceIntegration.rows[0]!.credentials = "not-a-sealed-blob";
    const raw = JSON.stringify(ifoodPlaced("ext-1"));
    expect((await rawPost(h, raw, sign(APP.clientSecret, raw))).status).toBe(401);
    expect(h.memory.tables.marketplaceInboxEvent.rows).toEqual([]);
  });

  it("still admits by the store's own key when the host's app port throws, and refuses what nothing proves", async () => {
    const h = createHarness({
      codeLinking: true,
      http: ifoodHttp(),
      appCredentials: () => {
        throw new Error("secrets down");
      },
    });
    await h.engine.saveIntegration({
      clientId: TENANT,
      provider: "IFOOD",
      externalMerchantId: "merchant-IFOOD",
      enabled: true,
      credentials: { clientId: "s", clientSecret: "s", webhookSecret: "store-own-hook" },
    });
    expect((await appPost(h, ifoodPlaced("ext-1"), "store-own-hook")).status).toBe(202);
    expect((await appPost(h, ifoodPlaced("ext-2"), APP.clientSecret)).status).toBe(401);
    expect(h.created.map((order) => order.clientId)).toEqual([TENANT]);
  });
});
