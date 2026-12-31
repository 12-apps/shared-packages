import { describe, expect, it } from "vitest";

import { ninetyNineFoodStoreCall, ninetyNineFoodStoreToken } from "../99food/token";
import { EXPIRED, NOW, REFRESHED, answer, openPlatform, store, tokenAnswer } from "../99food/__tests__/open-platform";
import type { AdapterCallContext, MarketplaceHttpResponse } from "../core/adapter";
import { bearer as ifoodBearer } from "../ifood/token";
import { IFOOD_SHIPPING_TOKEN_REFRESH_AHEAD_MS, shippingCall } from "../ifood/shipping-wire";
import { openDeliveryCall, type OpenDeliveryDialect } from "../open-delivery/client";
import { rappiTake } from "../rappi/outbound";
import { rappiSetStoreEnabled } from "../rappi/pause";
import { TENANT, createHarness } from "./harness";
import { scriptedHttp } from "./scripted-http";
import { sharedTokenStore } from "./shared-token-store";
import { slowTokenCache } from "./slow-token-cache";

/**
 * FUT-9608: a host's token cache lives in another process, so its answers come
 * later. Every adapter waits for them: a call ends with its token kept, or
 * forgotten, and the next one reads that.
 */

const AT = new Date("2026-12-31T12:00:00.000Z");
const HOSTS = {
  api: { SANDBOX: "https://api.test", PRODUCTION: "https://api.test" },
  token: { SANDBOX: "https://auth.test/oauth/token", PRODUCTION: "https://auth.test/oauth/token" },
};
const DIALECT: OpenDeliveryDialect = {
  provider: "OD",
  name: "OD",
  bases: HOSTS.api,
  tokenGrant: () => ({ contentType: "application/json", body: "{}" }),
  serialize: (body) => JSON.stringify(body),
};
const ORDER = { externalOrderId: "ext-1", externalDisplayId: null, hostOrderCode: "o-1", placedAt: AT };

/** A marketplace that sells `tok-<n>` and answers every other call with `status`. */
function marketplace(status: number) {
  const sold: string[] = [];
  const api = scriptedHttp((request): MarketplaceHttpResponse => {
    if (!request.url.endsWith("/oauth/token")) return { status, body: "{}" };
    const token = `tok-${sold.length + 1}`;
    sold.push(token);
    return { status: 200, body: JSON.stringify({ access_token: token, expires_in: 3600, accessToken: token, expiresIn: 3600 }) };
  });
  return { ...api, sold };
}

function context(status: number) {
  const api = marketplace(status);
  const { tokens, held } = slowTokenCache();
  const ctx: AdapterCallContext = {
    http: api.http,
    credentials: { clientId: "app", clientSecret: "secret", webhookSecret: null },
    environment: "PRODUCTION",
    tokens,
    now: AT,
    merchantId: "store-1",
  };
  return { ctx, held, sold: api.sold, requests: api.requests };
}

describe.each([
  ["Rappi's order call", (ctx: AdapterCallContext) => rappiTake(ctx, HOSTS, ORDER, { preparationMinutes: null })],
  ["Rappi's store switch", (ctx: AdapterCallContext) => rappiSetStoreEnabled(ctx, HOSTS, "store-1", true)],
  ["an Open Delivery call", (ctx: AdapterCallContext) => openDeliveryCall(ctx, DIALECT, { method: "GET", path: "/v1/x" })],
])("%s", (_name, call) => {
  it("keeps its token before it ends, and the next call buys none", async () => {
    const { ctx, held, sold } = context(200);
    await call(ctx);
    expect([...held.values()].map(({ token }) => token)).toEqual(["tok-1"]);
    await call(ctx);
    expect(sold).toEqual(["tok-1"]);
  });

  it("forgets a refused token before it ends", async () => {
    const { ctx, held } = context(401);
    expect(await call(ctx)).toMatchObject({ kind: "retry" });
    expect(held.size).toBe(0);
  });
});

describe("a 99Food store's token", () => {
  const LIFE = 900_000;

  it("is asked for with no refresh when there was none", async () => {
    const platform = openPlatform({ get: [tokenAnswer("tok-1", NOW + LIFE)] });
    const ctx = { ...store(platform.http).at(0), tokens: slowTokenCache().tokens };
    expect(await ninetyNineFoodStoreToken(ctx)).toEqual({ token: "tok-1" });
    expect(platform.paths()).toEqual(["get"]);
  });

  it("called expired before its time is marked so before the call is made again", async () => {
    const platform = openPlatform({
      get: [tokenAnswer("tok-1", NOW + LIFE), tokenAnswer("tok-2", NOW + LIFE)],
      refresh: [REFRESHED],
      other: [EXPIRED, answer(0, "ok", "{}")],
    });
    const shop = store(platform.http);
    const { tokens } = slowTokenCache();
    await ninetyNineFoodStoreToken({ ...shop.at(0), tokens });
    expect(await ninetyNineFoodStoreCall({ ...shop.at(60_000), tokens }, { method: "GET", path: "/v1/x", fields: {} })).toMatchObject({ kind: "ok" });
    expect(platform.paths()).toEqual(["get", "/v1/x", "refresh", "get", "/v1/x"]);
  });
});

describe("an iFood Shipping call", () => {
  it.each([
    ["renews a token inside its last minutes", 3600_000 - IFOOD_SHIPPING_TOKEN_REFRESH_AHEAD_MS, "Bearer tok-2"],
    ["keeps one with more time left", 3600_000 - IFOOD_SHIPPING_TOKEN_REFRESH_AHEAD_MS - 1, "Bearer tok-1"],
  ])("%s", async (_name, after, authorization) => {
    const { ctx, requests } = context(200);
    await ifoodBearer(ctx);
    await shippingCall({ ...ctx, now: new Date(AT.getTime() + after) }, { method: "GET", url: "https://merchant-api.ifood.com.br/x" });
    expect(requests.at(-1)?.headers.Authorization).toBe(authorization);
  });
});

describe("a store linked through the app", () => {
  /** iFood's code linking; the refresh keeps or rotates its token. */
  function linking(rotated: string | undefined) {
    const json = (body: unknown): MarketplaceHttpResponse => ({ status: 200, body: JSON.stringify(body) });
    return scriptedHttp((request) => {
      if (request.url.includes("/oauth/userCode")) return json({ userCode: "U", authorizationCodeVerifier: "v", verificationUrl: "https://p/x", expiresIn: 600 });
      if (!request.url.includes("/oauth/token")) return json([{ id: "m-1", name: "L" }]);
      const linked = (request.body ?? "").includes("authorization_code");
      return json({ accessToken: linked ? "linked" : "refreshed", expiresIn: 21_600, refreshToken: linked ? "r-1" : rotated });
    });
  }

  it.each([
    ["the same refresh token", "r-1"],
    ["a rotated one", "r-2"],
  ])("answered %s: the new access token is in the store before the call ends, and is read with no turn taken", async (_name, rotated) => {
    const shared = sharedTokenStore();
    const slow = { ...shared.store };
    slow.write = async (...args) => {
      await new Promise<void>((resolve) => setImmediate(resolve));
      await shared.store.write(...args);
    };
    const claimed: string[] = [];
    slow.claim = async (...args) => (claimed.push(args[0]), shared.store.claim(...args));
    const http = linking(rotated);
    const h = createHarness({ codeLinking: true, http, appCredentials: () => ({ clientId: "app", clientSecret: "s", webhookSecret: "w" }), tokenStore: slow });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
    await h.engine.finishLink({ clientId: TENANT, provider: "IFOOD", authorizationCode: "C", actorId: null, enabled: true });
    const writes = () => [...shared.lifetimes.keys()].length;
    expect(writes()).toBe(1);
    shared.texts.clear();

    await h.engine.linkedMerchants({ clientId: TENANT, provider: "IFOOD" });
    expect(shared.texts.size).toBe(1);
    expect(claimed).toHaveLength(1);

    await h.engine.linkedMerchants({ clientId: TENANT, provider: "IFOOD" });
    expect(claimed).toHaveLength(1);
    expect(http.requests.at(-1)?.headers.Authorization).toBe("Bearer refreshed");
  });
});
