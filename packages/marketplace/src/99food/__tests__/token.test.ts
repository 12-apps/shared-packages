import { describe, expect, it } from "vitest";

import { ninetyNineFoodStoreCall, ninetyNineFoodStoreToken } from "..";
import {
  APP_ID,
  APP_SECRET,
  BAD_SECRET,
  EXPIRED,
  NOT_AUTHORIZED,
  NOW,
  REFRESHED,
  SHOP,
  answer,
  openPlatform,
  store,
  tokenAnswer,
} from "./open-platform";
import { tokenKeys } from "../../__tests__/token-keys";

/** FUT-7704: the per-store token, against the answers FUT-6196 recorded. No case waits: a limit in force is a retry. */

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const LIFE = 15 * MINUTE;
const refused = (message: string) => ({ kind: "refused", status: 0, message, own: true });

describe("the store token", () => {
  it("[T1] gets it with the app's credentials and the store's id, in a POST body, and keeps it until it expires", async () => {
    const platform = openPlatform({ get: [tokenAnswer("tok-1", NOW + LIFE)] });
    const shop = store(platform.http);

    expect(await ninetyNineFoodStoreToken(shop.at(0))).toEqual({ token: "tok-1" });
    expect(await ninetyNineFoodStoreToken(shop.at(LIFE - 1))).toEqual({ token: "tok-1" });

    expect(platform.requests).toEqual([
      {
        method: "POST",
        url: "https://openapi.99food.com/v1/auth/authtoken/get",
        headers: { "Content-Type": "application/json" },
        body: `{"app_id":"${APP_ID}","app_secret":"${APP_SECRET}","app_shop_id":"${SHOP}"}`,
      },
    ]);
    expect(shop.flagged.times).toBe(0);
  });

  it("[T2] a process that knows no token: get, 10102, refresh, and a retry; the next attempt's get reads the new one", async () => {
    const platform = openPlatform({ get: [EXPIRED, tokenAnswer("tok-2", NOW + LIFE)], refresh: [REFRESHED] });
    const shop = store(platform.http);

    expect(await ninetyNineFoodStoreToken(shop.at(0))).toEqual({
      kind: "retry",
      reason: "99Food store token expired, and a refresh was asked for in the last 2 minutes: the next get is allowed in 30 s",
      retryAfterMs: 30 * SECOND,
    });
    expect(await ninetyNineFoodStoreToken(shop.at(10 * SECOND))).toEqual({
      kind: "retry",
      reason: "99Food store token asked again too soon: the next call is allowed in 20 s",
      retryAfterMs: 20 * SECOND,
    });
    expect(platform.paths()).toEqual(["get", "refresh"]);

    expect(await ninetyNineFoodStoreToken(shop.at(30 * SECOND))).toEqual({ token: "tok-2" });
    expect(platform.paths()).toEqual(["get", "refresh", "get"]);
    expect(shop.flagged.times).toBe(0);
  });

  it("[T3] a token known to have expired: refresh first, then get, in one go", async () => {
    const platform = openPlatform({ get: [tokenAnswer("tok-1", NOW + LIFE), tokenAnswer("tok-2", NOW + 2 * LIFE)], refresh: [REFRESHED] });
    const shop = store(platform.http);
    await ninetyNineFoodStoreToken(shop.at(0));

    expect(await ninetyNineFoodStoreToken(shop.at(LIFE))).toEqual({ token: "tok-2" });
    expect(platform.paths()).toEqual(["get", "refresh", "get"]);
  });

  it("[T4] refreshes at most once per 2 minutes, and gets at most once per 30 s, however often it is asked", async () => {
    const platform = openPlatform({ get: [EXPIRED], refresh: [REFRESHED] });
    const shop = store(platform.http);
    for (let second = 0; second <= 120; second += 5) await ninetyNineFoodStoreToken(shop.at(second * SECOND));
    expect(platform.paths()).toEqual(["get", "refresh", "get", "get", "get", "get", "refresh"]);
  });

  it("[T5] paces each store apart", async () => {
    const platform = openPlatform({ get: [EXPIRED], refresh: [REFRESHED] });
    const shop = store(platform.http);
    await ninetyNineFoodStoreToken(shop.at(0, "shop-1"));
    await ninetyNineFoodStoreToken(shop.at(0, "shop-2"));
    expect(platform.paths()).toEqual(["get", "refresh", "get", "refresh"]);
  });

  it("[T6] calls that ask at once share one get", async () => {
    const platform = openPlatform({ get: [tokenAnswer("tok-1", NOW + LIFE)] });
    const shop = store(platform.http);
    const asked = await Promise.all([ninetyNineFoodStoreToken(shop.at(0)), ninetyNineFoodStoreToken(shop.at(0))]);
    expect(asked).toEqual([{ token: "tok-1" }, { token: "tok-1" }]);
    expect(platform.paths()).toEqual(["get"]);
  });

  it("[T7] 10101 is final and flags the connection, once, from the get and from the refresh", async () => {
    for (const script of [{ get: [NOT_AUTHORIZED] }, { get: [EXPIRED], refresh: [NOT_AUTHORIZED] }]) {
      const shop = store(openPlatform(script).http);
      expect(await ninetyNineFoodStoreToken(shop.at(0))).toEqual(
        refused("99Food errno 10101: The store authorization information does not exist"),
      );
      expect(shop.flagged.times).toBe(1);
    }
  });

  it("[T8] 14106 (wrong secret) and 14105 (no such app) are final, and never flag the connection", async () => {
    for (const [said, message] of [
      [BAD_SECRET, "99Food errno 14106: Application key information failed inspection"],
      [answer(14105, "app_id does not exist"), "99Food errno 14105: app_id does not exist"],
    ] as const) {
      for (const script of [{ get: [said] }, { get: [EXPIRED], refresh: [said] }]) {
        const shop = store(openPlatform(script).http);
        expect(await ninetyNineFoodStoreToken(shop.at(0))).toEqual(refused(message));
        expect(shop.flagged.times).toBe(0);
      }
    }
  });

  it("[T9] any other errno, one we do not know included, is a retry that names it and never flags", async () => {
    for (const errno of [10001, 10100, 10103, 14103, 99999]) {
      for (const script of [{ get: [answer(errno, "said")] }, { get: [EXPIRED], refresh: [answer(errno, "said")] }]) {
        const shop = store(openPlatform(script).http);
        expect(await ninetyNineFoodStoreToken(shop.at(0))).toEqual({ kind: "retry", reason: `99Food errno ${errno}: said`, ...("refresh" in script ? { retryAfterMs: 120 * SECOND } : {}) });
        expect(shop.flagged.times).toBe(0);
      }
    }
  });

  it("[T10] a lost get or refresh is a retry, and counts against its limit", async () => {
    const lostGet = openPlatform({ get: [new Error("socket hang up")] });
    const first = store(lostGet.http);
    expect(await ninetyNineFoodStoreToken(first.at(0))).toEqual({ kind: "retry", reason: "socket hang up" });
    await ninetyNineFoodStoreToken(first.at(SECOND));
    expect(lostGet.paths()).toEqual(["get"]);

    const lostRefresh = openPlatform({ get: [EXPIRED], refresh: [new Error("timeout")] });
    const second = store(lostRefresh.http);
    expect(await ninetyNineFoodStoreToken(second.at(0))).toEqual({ kind: "retry", reason: "timeout", retryAfterMs: 120 * SECOND });
  });

  it("[T11] an ok answer with no token in it is a retry, and nothing is cached", async () => {
    for (const data of ["null", "{}", '{"auth_token":"","token_expiration_time":1}', '{"auth_token":"tok"}']) {
      const shop = store(openPlatform({ get: [answer(0, "ok", data)] }).http);
      expect(await ninetyNineFoodStoreToken(shop.at(0))).toEqual({ kind: "retry", reason: "99Food answered without a store token" });
      expect(tokenKeys(shop.tokens)).toEqual([]);
    }
  });

  it("[T12] a connection that names no store is refused without a call", async () => {
    const platform = openPlatform({});
    const ctx = { ...store(platform.http).at(0), merchantId: undefined };
    expect(await ninetyNineFoodStoreCall(ctx, { method: "GET", path: "/v1/x", fields: {} })).toEqual(refused("the connection names no merchant"));
    expect(platform.requests).toEqual([]);
  });

  it("[T13] after a refresh that failed, never says one is under way, and still waits out its 2 minutes", async () => {
    for (const failed of [new Error("timeout"), answer(10103, "said")]) {
      const platform = openPlatform({ get: [EXPIRED], refresh: [failed] });
      const shop = store(platform.http);
      await ninetyNineFoodStoreToken(shop.at(0));
      expect(await ninetyNineFoodStoreToken(shop.at(31 * SECOND))).toEqual({
        kind: "retry",
        reason: "99Food store token expired, and a refresh was asked for in the last 2 minutes: the next get is allowed in 30 s",
        retryAfterMs: 89 * SECOND,
      });
      expect(platform.paths()).toEqual(["get", "refresh", "get"]);
    }
  });
});

describe("a call as the store", () => {
  const detail = { method: "GET", path: "/v1/x", fields: { order_id: "7" } } as const;
  const OK = answer(0, "ok", '{"a":1}');

  it("[K1] adds the token to a GET's query and to a POST's body", async () => {
    const platform = openPlatform({ get: [tokenAnswer("tok-1", NOW + LIFE)], other: [OK] });
    const shop = store(platform.http);
    expect(await ninetyNineFoodStoreCall(shop.at(0), detail)).toEqual({ kind: "ok", data: { a: 1 } });
    await ninetyNineFoodStoreCall(shop.at(0), { ...detail, method: "POST" });
    expect(platform.requests[1]?.url).toBe("https://openapi.99food.com/v1/x?order_id=7&auth_token=tok-1");
    expect(platform.requests[2]?.body).toBe('{"order_id":"7","auth_token":"tok-1"}');
  });

  it("[K2] 10102 before the token's time: refresh, get, and the call once more", async () => {
    const platform = openPlatform({
      get: [tokenAnswer("tok-1", NOW + LIFE), tokenAnswer("tok-2", NOW + LIFE)],
      refresh: [REFRESHED],
      other: [EXPIRED, OK],
    });
    const shop = store(platform.http);
    await ninetyNineFoodStoreToken(shop.at(0));
    expect(await ninetyNineFoodStoreCall(shop.at(MINUTE), detail)).toEqual({ kind: "ok", data: { a: 1 } });
    expect(platform.paths()).toEqual(["get", "/v1/x", "refresh", "get", "/v1/x"]);
    expect(platform.requests.at(-1)?.url).toContain("auth_token=tok-2");
  });

  it("[K3] 10102 again on the renewed token is a retry, never a loop", async () => {
    const platform = openPlatform({
      get: [tokenAnswer("tok-1", NOW + LIFE), tokenAnswer("tok-2", NOW + LIFE)],
      refresh: [REFRESHED],
      other: [EXPIRED],
    });
    const shop = store(platform.http);
    await ninetyNineFoodStoreToken(shop.at(0));
    expect(await ninetyNineFoodStoreCall(shop.at(MINUTE), detail)).toEqual({
      kind: "retry",
      reason: "99Food errno 10102: The store authorization information has expired",
    });
    expect(platform.paths()).toEqual(["get", "/v1/x", "refresh", "get", "/v1/x"]);
  });

  it("[K4] a slow call's 10102 leaves alone the token another call renewed meanwhile", async () => {
    const box: { renew?: () => void } = {};
    const platform = openPlatform({ get: [tokenAnswer("tok-1", NOW + LIFE)], other: [EXPIRED, OK] });
    const shop = store(async (request) => {
      const said = await platform.http(request);
      box.renew?.();
      return said;
    });
    await ninetyNineFoodStoreToken(shop.at(0));
    const [key] = tokenKeys(shop.tokens);
    box.renew = () => shop.tokens.set(key!, { token: "tok-9", expiresAt: NOW + LIFE });
    expect(await ninetyNineFoodStoreCall(shop.at(0), detail)).toEqual({ kind: "ok", data: { a: 1 } });
    expect(platform.paths()).toEqual(["get", "/v1/x", "/v1/x"]);
    expect(platform.requests.at(-1)?.url).toContain("auth_token=tok-9");
  });

  it("[K5] hands the caller an errno about the call itself; one about our access is ours", async () => {
    const said = async (other: ReturnType<typeof answer>) => {
      const shop = store(openPlatform({ get: [tokenAnswer("tok-1", NOW + LIFE)], other: [other] }).http);
      return { result: await ninetyNineFoodStoreCall(shop.at(0), detail), flagged: shop.flagged.times };
    };
    expect(await said(answer(12004, "Error retrieving the order"))).toEqual({
      result: { kind: "errno", errno: 12004, message: "Error retrieving the order" },
      flagged: 0,
    });
    expect(await said(NOT_AUTHORIZED)).toEqual({
      result: refused("99Food errno 10101: The store authorization information does not exist"),
      flagged: 1,
    });
    expect(await said(BAD_SECRET)).toEqual({
      result: refused("99Food errno 14106: Application key information failed inspection"),
      flagged: 0,
    });
  });
});
