import { describe, expect, it } from "vitest";

import type { FetchOrderResult, MarketplaceAdapter, MarketplaceHttpResponse } from "../core/adapter";
import { MARKETPLACE_FETCH_ORDER_JOB, type FetchOrderJobPayload } from "../core/fetch-order";
import { createNinetyNineFoodAdapter, NINETY_NINE_FOOD_PROVIDER, ninetyNineFoodStoreToken } from "../99food";
import { NINETY_NINE_FOOD_ADAPTER_COPY_EN_US } from "../99food/en-US";
import { foodEvent } from "../99food/__tests__/fixtures";
import { BAD_SECRET, EXPIRED, NOT_AUTHORIZED, REFRESHED, answer, openPlatform } from "../99food/__tests__/open-platform";
import { TENANT, createHarness } from "./harness";
import { APP, openedConnection } from "./opened-connection";

/**
 * FUT-7704, through the engine: what a store token's refusal leaves behind,
 * with every log line. The order fetch here is a stand-in that only asks for
 * the token, since 99Food's own order calls do not use it yet.
 */

const P = NINETY_NINE_FOOD_PROVIDER;
const FIRST = { attempt: 1, maxAttempts: 3 };
const LAST = { attempt: 3, maxAttempts: 3 };

const adapter: MarketplaceAdapter = {
  ...createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_EN_US }),
  fetchOrder: async (ctx): Promise<FetchOrderResult> => {
    const bought = await ninetyNineFoodStoreToken(ctx);
    if ("token" in bought || bought.kind === "accepted") throw new Error("this suite scripts no token");
    return bought;
  },
};

/** The engine with one 99Food order announced and its fetch queued; what was logged and told before is dropped. */
async function announced(platform: ReturnType<typeof openPlatform>) {
  const h = createHarness({ http: platform, adapters: [adapter] });
  await h.connect(P);
  h.patchIntegration({ status: "VERIFIED" });
  const payload = foodEvent("orderNew");
  const event = h.engine.normalize(P, payload)!;
  await h.engine.deliver({ clientId: TENANT, event, payload, settings: { autoAccept: false, ackSlaSeconds: 300 } });
  const job = h.queued.find((queued) => queued.name === MARKETPLACE_FETCH_ORDER_JOB)!.payload as unknown as FetchOrderJobPayload;
  h.logged.length = 0;
  h.published.length = 0;
  const status = () => h.memory.tables.marketplaceIntegration.rows[0]?.status;
  return { h, job, status };
}

const failedLine = (job: FetchOrderJobPayload, reason: string) => ({
  level: "error",
  message: `${MARKETPLACE_FETCH_ORDER_JOB}: inbox row ${job.inboxId} failed: ${reason}`,
});

describe("a store token refused, through the engine", () => {
  it("[E1] 10101 flags the connection FAILED, tells the staff surfaces once, and is reported once", async () => {
    const { h, job, status } = await announced(openPlatform({ get: [NOT_AUTHORIZED] }));
    const reason = "refused 0: 99Food errno 10101: The store authorization information does not exist";

    expect(await h.engine.runFetchOrder(job, FIRST)).toEqual({ kind: "failed", reason });

    expect(status()).toBe("FAILED");
    expect(h.published).toEqual([TENANT]);
    expect(h.logged).toEqual([failedLine(job, reason)]);
  });

  it("[E2] 14106 is reported once and leaves the connection as it was: the store did nothing", async () => {
    const { h, job, status } = await announced(openPlatform({ get: [BAD_SECRET] }));
    const reason = "refused 0: 99Food errno 14106: Application key information failed inspection";

    expect(await h.engine.runFetchOrder(job, FIRST)).toEqual({ kind: "failed", reason });

    expect(status()).toBe("VERIFIED");
    expect(h.published).toEqual([]);
    expect(h.logged).toEqual([failedLine(job, reason)]);
  });

  it("[E3] an errno we do not know is retried in silence and reported once, with it, on the last attempt", async () => {
    const said: MarketplaceHttpResponse = answer(99999, "too many requests");
    const { h, job, status } = await announced(openPlatform({ get: [said] }));

    await expect(h.engine.runFetchOrder(job, FIRST)).rejects.toThrow("99Food errno 99999: too many requests");
    expect(h.logged).toEqual([]);

    h.clock.at = new Date(h.clock.at.getTime() + 30_000);
    const reason = "99Food errno 99999: too many requests";
    expect(await h.engine.runFetchOrder(job, LAST)).toEqual({ kind: "failed", reason });
    expect(status()).toBe("VERIFIED");
    expect(h.logged).toEqual([failedLine(job, reason)]);
  });

  it("[E4] an expired token found by a fresh process is a retry with nothing logged and nothing flagged", async () => {
    const platform = openPlatform({ get: [EXPIRED], refresh: [REFRESHED] });
    const { h, job, status } = await announced(platform);

    await expect(h.engine.runFetchOrder(job, FIRST)).rejects.toThrow("the next get is allowed in 30 s");

    expect(platform.paths()).toEqual(["get", "refresh"]);
    expect(status()).toBe("VERIFIED");
    expect(h.logged).toEqual([]);
  });
});

describe("the flag every opened connection carries", () => {
  it.each([
    ["its own credentials", "CREDENTIALS", JSON.stringify(APP)],
    ["a link through the centralized app", "LINKED", JSON.stringify({ clientId: "", clientSecret: "", webhookSecret: null, app: true })],
    ["a link with its own grant", "LINKED", JSON.stringify({ refreshToken: "refresh-1" })],
  ])("[W1] marks the connection FAILED and tells the staff surfaces: %s", async (_name, authMode, blob) => {
    const { refuse, status, told } = await openedConnection(authMode, blob, P);
    await refuse();
    expect({ status: status(), ...told }).toEqual({ status: "FAILED", published: [TENANT], logged: [] });
  });

  it("[W2] a flag that cannot be written never fails the call, and is reported once", async () => {
    const { refuse, status, told, breakDb } = await openedConnection("CREDENTIALS", JSON.stringify(APP), P);
    breakDb();
    await refuse();
    const logged = [`marketplace: ${P} connection of ${TENANT} not stamped FAILED: db down`];
    expect({ status: status(), ...told }).toEqual({ status: "VERIFIED", published: [], logged });
  });

  it("[W3] judges only the credentials the call was made with: ones entered meanwhile are left alone", async () => {
    const { refuse, status, setRow, told } = await openedConnection("CREDENTIALS", JSON.stringify(APP), P);
    setRow({ credentials: "sealed:other" });
    await refuse();
    expect({ status: status(), ...told }).toEqual({ status: "VERIFIED", published: [], logged: [] });
  });
});
