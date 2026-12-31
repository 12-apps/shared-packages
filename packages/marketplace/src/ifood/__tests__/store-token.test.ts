import { describe, expect, it } from "vitest";

import type { AdapterCallContext, MarketplaceHttp, MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import type { AdapterTokenCache } from "../../core/token-cache-port";
import { MARKETPLACE_FETCH_ORDER_JOB, type FetchOrderJobPayload } from "../../core/fetch-order";
import type { MarketplaceAppCredentialsPort } from "../../core/linking-port";
import { TENANT, createHarness, scriptedHttp, type Harness } from "../../__tests__/harness";
import { createMemoryDb } from "../../__tests__/memory-db";
import { sharedTokenStore } from "../../__tests__/shared-token-store";
import { IFOOD_APP_LINKING } from "../app-linking";
import { call as catalogueCall } from "../catalogue-call";
import { IFOOD_COURIER } from "../courier";
import { ifoodFetchOrder } from "../fetch-order";
import { call as interruptionCall } from "../interruptions";
import { ifoodLogisticsStep } from "../logistics";
import { ifoodConfirm } from "../outbound";
import { shippingCall } from "../shipping-wire";
import { bearer } from "../token";
import { IFOOD_MERCHANT, IFOOD_ORDER_ID, ifoodDocumentedOrder, ifoodPlacedById } from "./fixtures";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its own iFood and its own token cache; nothing is shared between cases. */

/**
 * FUT-9608: iFood writes the stores that authorized the app INTO the token at
 * the moment it is bought. The iFood below does the same: a call for a store
 * its token does not carry is a 403 (ESTIMATED: a 401 renews already).
 */

const APP = { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null };
const appCredentials: MarketplaceAppCredentialsPort = (provider) => (provider === "IFOOD" ? APP : null);
const FIRST = { attempt: 1, maxAttempts: 3 };
const LIFE_S = 21_600;
const T0 = Date.parse("2026-12-31T12:00:00.000Z");
const ORDER = { externalOrderId: IFOOD_ORDER_ID, externalDisplayId: null, hostOrderCode: "o-1", placedAt: new Date(T0) };
const json = (body: unknown): MarketplaceHttpResponse => ({ status: 200, body: JSON.stringify(body) });

/** iFood with the stores that authorized the app so far; each token carries the ones of its purchase. */
function ifood(...authorized: string[]) {
  const tokens = new Map<string, ReadonlySet<string>>();
  const stores = new Set(authorized);
  const carried = (request: MarketplaceHttpRequest) => tokens.get((request.headers.Authorization ?? "").replace("Bearer ", "")) ?? new Set<string>();
  const answer = (request: MarketplaceHttpRequest): MarketplaceHttpResponse => {
    if (request.url.endsWith("/oauth/token")) {
      const accessToken = `tok-${tokens.size + 1}`;
      tokens.set(accessToken, new Set(stores));
      return json({ accessToken, expiresIn: LIFE_S });
    }
    if (request.url.includes("/merchant/v1.0/merchants?")) return json([...carried(request)].map((id) => ({ id, name: id, corporateName: id })));
    if (!carried(request).has(IFOOD_MERCHANT)) return { status: 403, body: '{"code":"Forbidden"}' };
    return request.method === "GET" ? json(ifoodDocumentedOrder()) : { status: 202, body: "" };
  };
  return { ...scriptedHttp(answer), authorize: (id: string) => stores.add(id), bought: () => tokens.size };
}

/** Two processes of one host over one database and one token store: a web server and a jobs worker. */
function processes(api: ReturnType<typeof ifood>) {
  const store = createMemoryDb();
  const { store: tokenStore } = sharedTokenStore();
  const process = () => createHarness({ http: api, appCredentials, store, tokenStore });
  return { web: process(), worker: process(), rows: store.tables };
}

/** Link this tenant to the store `ifoodPlacedById` orders come from. */
async function linked(h: Harness) {
  await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
  return h.engine.selectLinkedMerchant({ clientId: TENANT, provider: "IFOOD", merchantId: IFOOD_MERCHANT });
}

/** An order iFood only named, delivered to this process: the job that reads it. */
async function announced(h: Harness): Promise<FetchOrderJobPayload> {
  const payload = ifoodPlacedById();
  const event = h.engine.normalize("IFOOD", payload)!;
  await h.engine.deliver({ clientId: TENANT, event, payload, settings: { autoAccept: false, ackSlaSeconds: 300 } });
  return h.queued.find((job) => job.name === MARKETPLACE_FETCH_ORDER_JOB)!.payload as FetchOrderJobPayload;
}

const status = (rows: ReturnType<typeof createMemoryDb>["tables"]) => rows.marketplaceIntegration.rows[0]?.status;

describe("a store that authorizes while a process holds an older token", () => {
  it("is listed by the link check, picked, and served by every process with one new token", async () => {
    const api = ifood("another-store");
    const { web, worker, rows } = processes(api);
    // The worker bought its token before the store authorized.
    await web.engine.startLink({ clientId: "tenant-2", provider: "IFOOD" });
    await worker.engine.sweepLinks();
    expect(api.bought()).toBe(1);
    api.authorize(IFOOD_MERCHANT);
    for (const h of [web, worker]) h.setNow(new Date(h.clock.at.getTime() + 60_000));

    expect(await linked(web)).toMatchObject({ kind: "selected" });
    const order = await announced(worker);
    expect(await worker.engine.runFetchOrder(order, FIRST)).toMatchObject({ kind: "ingested" });

    expect(api.bought()).toBe(2);
    expect(status(rows)).toBe("VERIFIED");
  });
});

/** What an adapter call is handed, `minutes` after the start, for one store over one cache. */
function callAt(api: ReturnType<typeof ifood>, tokens: AdapterTokenCache, minutes = 0, merchantId: string | undefined = IFOOD_MERCHANT): AdapterCallContext {
  return {
    http: api.http,
    credentials: APP,
    environment: "PRODUCTION",
    tokens,
    now: new Date(T0 + minutes * 60_000),
    ...(merchantId === undefined ? {} : { merchantId }),
  };
}

const confirm = (ctx: AdapterCallContext) => ifoodConfirm(ctx, ORDER);
const fetchOrder = (ctx: AdapterCallContext) => ifoodFetchOrder(ctx, { externalOrderId: IFOOD_ORDER_ID }, { missingStreetNumber: "no number" });
const REFUSED = { kind: "refused", status: 403 };

describe("a 403 for a store, on a token bought before it authorized", () => {
  it.each([
    ["confirm", confirm, "accepted"],
    ["fetchOrder", fetchOrder, "order"],
    ["the courier's tracking", (ctx: AdapterCallContext) => IFOOD_COURIER.tracking!(ctx, ORDER), "ok"],
    ["the catalogue's read", (ctx: AdapterCallContext) => catalogueCall({ ...ctx, externalMerchantId: IFOOD_MERCHANT }, "GET", "catalogs"), undefined],
    ["the interruptions", (ctx: AdapterCallContext) => interruptionCall(ctx, { method: "GET", url: "https://merchant-api.ifood.com.br/x" }), undefined],
    ["a Logistics step", (ctx: AdapterCallContext) => ifoodLogisticsStep(ctx, IFOOD_ORDER_ID, "GOING_TO_ORIGIN"), "accepted"],
    ["a Shipping read", (ctx: AdapterCallContext) => shippingCall(ctx, { method: "GET", url: "https://merchant-api.ifood.com.br/x" }), "answer"],
  ])("%s buys one new token and is made again, inside the same call", async (_name, call, kind) => {
    const api = ifood();
    const tokens: AdapterTokenCache = new Map();
    await bearer(callAt(api, tokens));
    api.authorize(IFOOD_MERCHANT);

    const answer = (await call(callAt(api, tokens, 10))) as { kind?: string; status?: number };

    if (kind === "ok") expect(answer).not.toMatchObject(REFUSED);
    else expect(answer).toMatchObject(kind === undefined ? { status: 200 } : { kind });
    expect(api.bought()).toBe(2);
    expect(api.requests.map((request) => request.headers.Authorization).filter(Boolean)).toEqual(["Bearer tok-1", "Bearer tok-2"]);
  });

  it("a store with no authorization stays refused, with one token bought and not one per call", async () => {
    const api = ifood();
    const tokens: AdapterTokenCache = new Map();
    await bearer(callAt(api, tokens));

    for (const minutes of [10, 11, 60, 300]) {
      expect(await confirm(callAt(api, tokens, minutes))).toMatchObject(REFUSED);
      expect(await fetchOrder(callAt(api, tokens, minutes))).toMatchObject({ ...REFUSED, own: true });
    }

    expect(api.bought()).toBe(2);
  });

  it("a token this very call bought is not bought again: it carries every authorization there is", async () => {
    const api = ifood();
    const tokens: AdapterTokenCache = new Map();

    expect(await confirm(callAt(api, tokens))).toMatchObject(REFUSED);
    expect(await confirm(callAt(api, tokens, 30))).toMatchObject(REFUSED);

    expect(api.bought()).toBe(1);
  });

  it("two refused stores do not renew the token in turns", async () => {
    const api = ifood();
    const tokens: AdapterTokenCache = new Map();
    await bearer(callAt(api, tokens));

    for (const minutes of [10, 20, 30, 40]) {
      await confirm(callAt(api, tokens, minutes));
      await confirm(callAt(api, tokens, minutes + 5, "another-store"));
    }

    expect(api.bought()).toBe(3);
  });

  it("the refusal is remembered until its token expires; a store that authorized meanwhile is served then", async () => {
    const api = ifood();
    const tokens: AdapterTokenCache = new Map();
    await confirm(callAt(api, tokens));
    api.authorize(IFOOD_MERCHANT);

    expect(await confirm(callAt(api, tokens, LIFE_S / 60 - 1))).toMatchObject(REFUSED);
    expect(await confirm(callAt(api, tokens, LIFE_S / 60))).toEqual({ kind: "accepted" });
    expect(api.bought()).toBe(2);
  });

  it("a link check's token serves a store remembered as refused at once", async () => {
    const api = ifood();
    const tokens: AdapterTokenCache = new Map();
    await confirm(callAt(api, tokens));
    api.authorize(IFOOD_MERCHANT);

    expect(await IFOOD_APP_LINKING.merchants(callAt(api, tokens, 5))).toMatchObject({ kind: "ok", value: [{ id: IFOOD_MERCHANT }] });

    expect(await confirm(callAt(api, tokens, 5))).toEqual({ kind: "accepted" });
    expect(api.bought()).toBe(2);
  });

  it("takes the token another process bought meanwhile, and buys none", async () => {
    const api = ifood();
    const tokens: AdapterTokenCache = new Map();
    await bearer(callAt(api, tokens));
    api.authorize(IFOOD_MERCHANT);
    const newer = new Map() as AdapterTokenCache;
    await bearer(callAt(api, newer, 9));
    const other = (await newer.get("IFOOD:PRODUCTION:app-id"))!;
    const ctx = callAt(api, tokens, 10);
    const swapped: MarketplaceHttp = async (request) => {
      const answer = await api.http(request);
      if (answer.status === 403) await tokens.set("IFOOD:PRODUCTION:app-id", other);
      return answer;
    };

    expect(await confirm({ ...ctx, http: swapped })).toEqual({ kind: "accepted" });
    expect(api.bought()).toBe(2);
  });

  it.each([
    ["a call that names no store", { merchantId: undefined }],
    ["a store's own grant", { grant: { key: "LINK:x", accessToken: async () => ({ token: "tok-1" }) } }],
  ])("%s is refused as it is", async (_name, patch) => {
    const api = ifood();
    const tokens: AdapterTokenCache = new Map();
    await bearer(callAt(api, tokens));
    api.authorize(IFOOD_MERCHANT);

    const before = api.requests.length;
    expect(await confirm({ ...callAt(api, tokens, 10), ...patch })).toMatchObject(REFUSED);
    expect(api.requests).toHaveLength(before + 1);
    expect(api.bought()).toBe(1);
  });

  it("a Shipping POST refused with 403, then a grant that never answers, is a plain retry: nothing was applied", async () => {
    const api = ifood();
    const tokens: AdapterTokenCache = new Map();
    await bearer(callAt(api, tokens));
    const lost: MarketplaceHttp = async (request) => {
      if (request.url.endsWith("/oauth/token")) throw new Error(`lost ${request.body}`);
      return api.http(request);
    };

    const answer = await shippingCall(
      { ...callAt(api, tokens, 10), http: lost },
      { method: "POST", url: "https://merchant-api.ifood.com.br/x", idempotencyKey: "k" },
    );

    expect(answer).toEqual({ kind: "retry", reason: "iFood token request got no answer" });
  });
});

describe("a token grant iFood refuses, or answers with no token", () => {
  const calls: [string, (ctx: AdapterCallContext) => Promise<unknown>][] = [
    ["confirm", confirm],
    ["the courier's tracking", (ctx) => IFOOD_COURIER.tracking!(ctx, ORDER)],
    ["the catalogue's read", (ctx) => catalogueCall({ ...ctx, externalMerchantId: IFOOD_MERCHANT }, "GET", "catalogs")],
    ["the interruptions", (ctx) => interruptionCall(ctx, { method: "GET", url: "https://merchant-api.ifood.com.br/x" })],
  ];
  it.each(calls)("%s answers why, and is not sent", async (_name, call) => {
    for (const [grant, reason] of [
      [{ status: 503, body: "" }, /./],
      [json({}), /without a token/],
      [{ status: 200, body: "<html>" }, /without a token/],
    ] as const) {
      const http = scriptedHttp(() => grant);
      const tokens: AdapterTokenCache = new Map();
      const answer = await call({ ...callAt(ifood(), tokens), http: http.http });
      expect(answer).toMatchObject({ kind: "retry", reason: expect.stringMatching(reason) });
      expect(http.requests).toHaveLength(1);
    }
  });
});

describe("a linked store's grant that throws", () => {
  const grantFailing = (after: number) => {
    const asked: string[] = [];
    const accessToken = async () => {
      if (asked.push("ask") > after) throw new Error("secret in the text");
      return { token: "stale" };
    };
    return { key: "LINK:x", accessToken };
  };

  it.each([
    ["before the call left", 0],
    ["after a 401", 1],
  ])("%s: a Shipping POST is a plain retry, in fixed words", async (_name, after) => {
    const http = scriptedHttp(() => ({ status: 401, body: "" }));
    const ctx = { ...callAt(ifood(), new Map()), http: http.http, grant: grantFailing(after) };
    const answer = await shippingCall(ctx, { method: "POST", url: "https://merchant-api.ifood.com.br/x", idempotencyKey: "k" });
    expect(answer).toEqual({ kind: "retry", reason: "iFood token request got no answer" });
  });
});

describe("the link check's token", () => {
  const list = (ctx: AdapterCallContext) => IFOOD_APP_LINKING.merchants(ctx);
  const seconds = (count: number) => count / 60;

  it("is at most 10 s old: checks that come together buy one, a later one buys its own", async () => {
    const api = ifood();
    const tokens: AdapterTokenCache = new Map();

    await Promise.all([list(callAt(api, tokens)), list(callAt(api, tokens)), list(callAt(api, tokens))]);
    await list(callAt(api, tokens, seconds(10)));
    expect(api.bought()).toBe(1);

    await list(callAt(api, tokens, seconds(11)));
    expect(api.bought()).toBe(2);
  });

  it("is the one every other call then speaks with, until it expires", async () => {
    const api = ifood();
    const tokens: AdapterTokenCache = new Map();
    await bearer(callAt(api, tokens));
    api.authorize(IFOOD_MERCHANT);
    await list(callAt(api, tokens, 1));

    expect(await confirm(callAt(api, tokens, 300))).toEqual({ kind: "accepted" });
    expect(api.bought()).toBe(2);
  });
});
