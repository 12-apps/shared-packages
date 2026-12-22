import { describe, expect, it } from "vitest";

import type { MarketplaceAdapter } from "../../core/adapter";
import { TENANT, createHarness, type Harness } from "../../__tests__/harness";
import { MINUTE, OPT_IN_PATH, drain, engineOver, foodAdapter, requestsPlatform, timedOut, type Platform } from "./cancel-requests";
import { NOT_AUTHORIZED, answer } from "./open-platform";
import { P, SHOP, connect } from "./order-calls";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness inside the case; the rule reads a call on
   that local as a write to shared state. */

/**
 * FUT-7710, the contract: 99Food asks a store about a customer's request to
 * cancel only after the store said it wants to be asked (`shop/apply/set`,
 * page 1951). Connecting the store says it, from a job: the connection never
 * waits on 99Food and never falls because of it.
 *
 * NOT recorded: the answers are the docs' examples. The jobs are run by the
 * names they were queued under, so no row says what the job is called.
 * 99Food takes one `shop/apply/set` a minute (page 1923).
 */

const optIns = (http: Platform) => http.bodies(OPT_IN_PATH).map((body) => JSON.parse(body) as Record<string, unknown>);

/** The clock at each `shop/apply/set`. */
function timed(http: Platform, clock: () => Date) {
  const at: number[] = [];
  const watched = {
    ...http,
    http: async (request: Parameters<Platform["http"]>[0]) => {
      if (new URL(request.url).pathname === OPT_IN_PATH) at.push(clock().getTime());
      return http.http(request);
    },
  };
  return { watched, at };
}

const connected = async (h: Harness): Promise<boolean> => (await h.engine.target(TENANT, P))?.enabled ?? false;
const complaints = (h: Harness) => h.logged.filter((line) => line.level !== "info");

describe("[O] asking 99Food for the customers' requests", () => {
  it("[O1] connecting a store queues it, and the job says yes to cancel requests and not yet to refunds", async () => {
    const http = requestsPlatform();
    const h = engineOver(http);
    await connect(h);
    expect(http.requests).toEqual([]);
    await drain(h);

    expect(optIns(http)).toEqual([{ auth_token: "token-shop-1-1", receive_cancel_apply: 1, receive_refund_apply: 0 }]);
  });

  it("[O2] linking through the software's app does the same", async () => {
    const http = requestsPlatform();
    // 99Food's own linking is FUT-7705's: a stand-in lists the store.
    const linkable: MarketplaceAdapter = {
      ...foodAdapter(),
      appLinking: {
        portalUrl: "https://merchant.99app.com/",
        merchants: async () => ({ kind: "ok", value: [{ id: SHOP, name: "Loja", corporateName: null }] }),
        address: async () => ({ kind: "ok", value: null }),
      },
    };
    const h = engineOver(http, { adapters: [linkable], appCredentials: () => ({ clientId: "1152921557674426643", clientSecret: "made-up", webhookSecret: null }) });
    await h.engine.startLink({ clientId: TENANT, provider: P });
    expect(await h.engine.selectLinkedMerchant({ clientId: TENANT, provider: P, merchantId: SHOP })).toMatchObject({ kind: "selected" });
    await drain(h);

    expect(optIns(http)).toEqual([{ auth_token: "token-shop-1-1", receive_cancel_apply: 1, receive_refund_apply: 0 }]);
  });

  it("[O3] lost on the way, it is sent again a minute later or more", async () => {
    const box: { h?: Harness } = {};
    const { watched, at } = timed(requestsPlatform({ optIn: [timedOut(), answer(0, "ok")] }), () => box.h!.clock.at);
    const h = engineOver(watched);
    box.h = h;
    await connect(h);
    await drain(h);

    expect(at).toHaveLength(2);
    expect(at[1]! - at[0]!).toBeGreaterThanOrEqual(MINUTE);
  });

  it("[O4] refused every time, it stops after a few tries, a line says so, and the store stays connected", async () => {
    const box: { h?: Harness } = {};
    const { watched, at } = timed(requestsPlatform({ optIn: [answer(10100, "system busy")] }), () => box.h!.clock.at);
    const h = engineOver(watched);
    box.h = h;
    await connect(h);
    await drain(h);

    expect(at.length).toBeGreaterThan(1);
    expect(at.length).toBeLessThanOrEqual(6);
    const gaps = at.slice(1).map((moment, index) => moment - at[index]!);
    expect(gaps.filter((gap) => gap < MINUTE)).toEqual([]);
    expect(complaints(h)).not.toEqual([]);
    expect(await connected(h)).toBe(true);
  });

  it("[O5] a final no (10101) is asked once, a line says so, and the store stays connected", async () => {
    const http = requestsPlatform({ optIn: [NOT_AUTHORIZED] });
    const h = engineOver(http);
    await connect(h);
    await drain(h);

    expect(http.count(OPT_IN_PATH)).toBe(1);
    expect(complaints(h)).not.toEqual([]);
    expect(await connected(h)).toBe(true);
  });

  it("[O6] a queue that takes nothing does not stop the connection, and a line says so", async () => {
    const h = engineOver(requestsPlatform(), { queueDown: true });
    await connect(h);

    expect(await connected(h)).toBe(true);
    expect(complaints(h)).not.toEqual([]);
  });

  it("[O7] connecting again asks again: it is the same yes", async () => {
    const http = requestsPlatform();
    const h = engineOver(http);
    await connect(h);
    await drain(h);
    const since = h.queued.length;
    h.setNow(new Date(h.clock.at.getTime() + 10 * MINUTE));
    await connect(h);
    await drain(h, since);

    expect(optIns(http).map(({ receive_cancel_apply }) => receive_cancel_apply)).toEqual([1, 1]);
  });

  it("[O8] [guard] saving another setting, or switching the store off, asks nothing", async () => {
    const http = requestsPlatform();
    const h = engineOver(http);
    await connect(h);
    const since = h.queued.length;
    await h.engine.saveIntegration({ clientId: TENANT, provider: P, autoAccept: true });
    await h.engine.saveIntegration({ clientId: TENANT, provider: P, enabled: false });
    await drain(h, since);

    expect(http.count(OPT_IN_PATH)).toBe(0);
  });

  it("[O9] a store connected switched off is asked for only when it is switched on", async () => {
    const http = requestsPlatform();
    const h = engineOver(http);
    await h.engine.saveIntegration({
      clientId: TENANT,
      provider: P,
      enabled: false,
      externalMerchantId: SHOP,
      credentials: { clientId: "1152921557674426643", clientSecret: "made-up", webhookSecret: null },
    });
    await drain(h);
    expect(http.count(OPT_IN_PATH)).toBe(0);
    const since = h.queued.length;
    await h.engine.saveIntegration({ clientId: TENANT, provider: P, enabled: true });
    await drain(h, since);

    expect(http.count(OPT_IN_PATH)).toBe(1);
  });

  it("[O10] two stores of one app: each is asked for with its own token", async () => {
    const http = requestsPlatform();
    const h = engineOver(http);
    await connect(h);
    await connect(h, "tenant-2", "shop-2");
    await drain(h);

    expect(optIns(http).map(({ auth_token }) => auth_token)).toEqual(["token-shop-1-1", "token-shop-2-1"]);
  });

  it("[O11] [guard] connecting iFood queues nothing new", async () => {
    const h = createHarness({ selectedColumnsOnly: true });
    await h.connect();
    expect(h.queued).toEqual([]);
  });
});
