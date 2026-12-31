import { describe, expect, it } from "vitest";

import type { AdapterCallContext } from "../core/adapter";
import type { AdapterTokenCache } from "../core/token-cache-port";
import { cachedToken, callMerchantId, merchantTokenKey, singleFlightToken, type TokenPurchase } from "../core/adapter-token";
import { readOutboundConnection } from "../core/integration";
import type { EngineContext } from "../core/ports";
import { createMemoryDb } from "./memory-db";
import { tokenKeys } from "./token-keys";

/* eslint-disable test-flakiness/no-database-operations --
   Each case seeds its OWN in-memory fake (`createMemoryDb`), built inside the case. */

/**
 * FUT-7701: the engine's per-merchant token rules, the same for every
 * marketplace (a token bought for ONE store of an app, as 99Food's is), and
 * the connection's merchant id handed to every call.
 */

const T0 = Date.parse("2026-12-21T12:00:00.000Z");
const APP = { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null };

function call(tokens: AdapterTokenCache, now = new Date(T0)): Pick<AdapterCallContext, "tokens" | "now" | "environment" | "credentials"> {
  return { tokens, now, environment: "PRODUCTION", credentials: APP };
}

/** A buy that answers `token-<n>` valid for `lifeMs`, counting its calls, released by hand. */
function seller(lifeMs = 60_000) {
  const bought: string[] = [];
  const gate: { open?: () => void } = {};
  const opened = new Promise<void>((resolve) => {
    gate.open = resolve;
  });
  const buy = (merchantId: string, now = new Date(T0)) => async (): Promise<TokenPurchase> => {
    bought.push(merchantId);
    await opened;
    return { token: `token-${merchantId}-${bought.length}`, expiresAt: now.getTime() + lifeMs };
  };
  const release = () => gate.open?.();
  return { bought, buy, release };
}

describe("a token per merchant", () => {
  it("[T1] two stores of one app get two tokens under two keys", async () => {
    const tokens: AdapterTokenCache = new Map();
    const ctx = call(tokens);
    const s = seller();

    const first = cachedToken(ctx, merchantTokenKey("NINETY_NINE", ctx, "m-1"), s.buy("m-1"));
    const second = cachedToken(ctx, merchantTokenKey("NINETY_NINE", ctx, "m-2"), s.buy("m-2"));
    s.release();

    expect(await first).toEqual({ token: "token-m-1-2" });
    expect(await second).toEqual({ token: "token-m-2-2" });
    expect(tokenKeys(tokens)).toEqual([
      "NINETY_NINE:PRODUCTION:app-id:merchant:m-1",
      "NINETY_NINE:PRODUCTION:app-id:merchant:m-2",
    ]);
  });

  it("[T2] a valid token is served from the cache; one past its expiry is bought again", async () => {
    const tokens: AdapterTokenCache = new Map();
    const key = merchantTokenKey("NINETY_NINE", call(tokens), "m-1");
    const buys: Date[] = [];
    const buy = (now: Date) => async (): Promise<TokenPurchase> => {
      buys.push(now);
      return { token: `token-${buys.length}`, expiresAt: now.getTime() + 60_000 };
    };

    expect(await cachedToken(call(tokens), key, buy(new Date(T0)))).toEqual({ token: "token-1" });
    const almost = new Date(T0 + 59_999);
    expect(await cachedToken(call(tokens, almost), key, buy(almost))).toEqual({ token: "token-1" });
    const expired = new Date(T0 + 60_000);
    expect(await cachedToken(call(tokens, expired), key, buy(expired))).toEqual({ token: "token-2" });
    expect(buys).toHaveLength(2);
  });

  it("[T3] concurrent asks for one merchant run ONE buy and share its answer", async () => {
    const tokens: AdapterTokenCache = new Map();
    const ctx = call(tokens);
    const key = merchantTokenKey("NINETY_NINE", ctx, "m-1");
    const s = seller();

    const asks = [cachedToken(ctx, key, s.buy("m-1")), cachedToken(ctx, key, s.buy("m-1")), cachedToken(ctx, key, s.buy("m-1"))];
    s.release();

    expect(await Promise.all(asks)).toEqual([{ token: "token-m-1-1" }, { token: "token-m-1-1" }, { token: "token-m-1-1" }]);
    expect(s.bought).toEqual(["m-1"]);
  });

  it("a refused buy caches nothing; a buy that throws is a retry, and the next ask buys again", async () => {
    const tokens: AdapterTokenCache = new Map();
    const ctx = call(tokens);
    const key = merchantTokenKey("NINETY_NINE", ctx, "m-1");

    expect(await cachedToken(ctx, key, async () => ({ kind: "refused", status: 401, message: "bad app" }))).toEqual({
      kind: "refused",
      status: 401,
      message: "bad app",
    });
    expect(
      await cachedToken(ctx, key, () => {
        throw new Error("socket hang up");
      }),
    ).toEqual({ kind: "retry", reason: "socket hang up" });
    expect(tokenKeys(tokens)).toEqual([]);
    expect(await cachedToken(ctx, key, async () => ({ token: "fresh", expiresAt: T0 + 1 }))).toEqual({ token: "fresh" });
  });

  it("the single flight is per engine: two caches never share a buy", async () => {
    const calls: number[] = [];
    const buy = async () => {
      calls.push(calls.length);
      return { token: `t-${calls.length}` };
    };
    const [a, b] = await Promise.all([singleFlightToken(new Map(), "k", buy), singleFlightToken(new Map(), "k", buy)]);
    expect([a, b]).toEqual([{ token: "t-1" }, { token: "t-2" }]);
  });
});

describe("the call's merchant", () => {
  it("[T4] a call naming no merchant is refused for good, as our own fault", () => {
    const refusal = { kind: "refused", status: 0, message: "the connection names no merchant", own: true };
    expect(callMerchantId({})).toEqual(refusal);
    expect(callMerchantId({ merchantId: "  " })).toEqual(refusal);
    expect(callMerchantId({ merchantId: "5764607523034234880" })).toEqual({ merchantId: "5764607523034234880" });
  });
});

describe("the connection hands its merchant id to every call", () => {
  const seal = (plaintext: string) => `sealed:${Buffer.from(plaintext).toString("base64")}`;
  const open = (sealed: string) => Buffer.from(sealed.slice("sealed:".length), "base64").toString();

  const LINKED_APP = { clientId: "linked-app", clientSecret: "linked-secret", webhookSecret: null };

  /** The connection read for a row of `authMode`, holding `blob`, naming `externalMerchantId`. */
  async function connectionWith(externalMerchantId: string | null, authMode = "CREDENTIALS", blob = JSON.stringify(APP)) {
    const memory = createMemoryDb();
    await memory.db.marketplaceIntegration.upsert({
      where: { clientId_provider: { clientId: "tenant-1", provider: "IFOOD" } },
      update: {},
      create: {
        clientId: "tenant-1",
        provider: "IFOOD",
        environment: "PRODUCTION",
        enabled: true,
        authMode,
        externalMerchantId,
        credentials: seal(blob),
      },
    });
    const ports = { db: async () => memory.db, secrets: { seal, open }, appCredentials: async () => LINKED_APP };
    const ctx = { ports, tokens: new Map() } as unknown as EngineContext;
    return readOutboundConnection(ctx, "tenant-1", "IFOOD");
  }

  it("[T6] names the connection's merchant", async () => {
    expect(await connectionWith("5764607523034234880")).toEqual({
      environment: "PRODUCTION",
      credentials: APP,
      merchantId: "5764607523034234880",
      connectionRefused: expect.any(Function) as unknown,
    });
  });

  it("[T6] names the merchant of a store linked through the centralized app", async () => {
    const appLink = JSON.stringify({ clientId: "", clientSecret: "", webhookSecret: null, app: true });
    expect(await connectionWith("5764607523034234880", "LINKED", appLink)).toEqual({
      environment: "PRODUCTION",
      credentials: LINKED_APP,
      merchantId: "5764607523034234880",
      connectionRefused: expect.any(Function) as unknown,
    });
  });

  it("[T6] names the merchant of a store linked with its own grant", async () => {
    const connection = await connectionWith("5764607523034234880", "LINKED", JSON.stringify({ refreshToken: "refresh-1" }));
    expect(connection).toMatchObject({ environment: "PRODUCTION", credentials: LINKED_APP, merchantId: "5764607523034234880" });
    expect(connection?.grant?.key).toBe("LINK:IFOOD:PRODUCTION:tenant-1");
  });

  it("[T6] hands no key at all when the connection names none", async () => {
    for (const id of [null, ""]) {
      const connection = await connectionWith(id);
      expect(connection).toEqual({ environment: "PRODUCTION", credentials: APP, connectionRefused: expect.any(Function) as unknown });
      expect(connection && "merchantId" in connection).toBe(false);
    }
  });
});
