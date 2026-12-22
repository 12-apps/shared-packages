import { describe, expect, it } from "vitest";

import type { MarketplaceAdapter, OutboundResult } from "../../core/adapter";
import { pacedCall } from "../../core/call-pace";
import { MARKETPLACE_FETCH_ORDER_JOB, type FetchOrderJobPayload } from "../../core/fetch-order";
import { TENANT, createHarness, scriptedHttp, type Harness } from "../../__tests__/harness";
import { throughQueue, type Attempt } from "../../__tests__/waiting-queue";
import { createNinetyNineFoodAdapter, NINETY_NINE_FOOD_PROVIDER, normalizeOpenDeliveryOrder } from "..";
import type { NinetyNineFoodRequest } from "../client";
import { NINETY_NINE_FOOD_ADAPTER_COPY_EN_US } from "../en-US";
import { ninetyNineFoodStoreCall, ninetyNineFoodStoreToken } from "../token";
import { SPEC_MERCHANT_ID, SPEC_ORDER_ID, foodEvent, specOrder } from "./fixtures";
import { EXPIRED, REFRESHED, answer, openPlatform, store, tokenAnswer } from "./open-platform";

/**
 * FUT-7876 through 99Food's token limits: the token port names the time left
 * on the limit that applies, and a job that meets a store with no token waits
 * it out. The engine and the token port are the real ones; the platform and
 * the queue are fakes on one clock. [guard] marks a case that already held
 * before FUT-7876.
 *
 * The adapter's own order calls are still Open Delivery's, so `mounted` puts
 * the fetch and the confirm on the Open Platform call the token port serves.
 */

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const LIFE = 15 * MINUTE;
const BUSY = answer(10003, "system busy");
const PROVIDER = NINETY_NINE_FOOD_PROVIDER;
const FETCH_BACKOFF_MS = 5 * SECOND;
const OUTBOUND_BACKOFF_MS = 30 * SECOND;

describe("the time the token port asks a job to wait", () => {
  it("a call asked again too soon names the time left on its own limit", async () => {
    const shop = store(openPlatform({}).http);
    const call = async (): Promise<string> => "answered";
    await pacedCall(shop.at(0), "get", 30 * SECOND, call);
    expect(await pacedCall(shop.at(10_500), "get", 30 * SECOND, call)).toMatchObject({ kind: "retry", retryAfterMs: 19_500 });
  });

  it("10102 and a refresh asked for: the time until the next get, then what is left of it", async () => {
    const shop = store(openPlatform({ get: [EXPIRED], refresh: [REFRESHED] }).http);
    expect(await ninetyNineFoodStoreToken(shop.at(0))).toMatchObject({ kind: "retry", retryAfterMs: 30 * SECOND });
    expect(await ninetyNineFoodStoreToken(shop.at(10 * SECOND))).toMatchObject({ kind: "retry", retryAfterMs: 20 * SECOND });
  });

  it("a refresh that failed: the time until a refresh is allowed again, since no get can read a token before it", async () => {
    const shop = store(openPlatform({ get: [EXPIRED], refresh: [BUSY] }).http);
    expect(await ninetyNineFoodStoreToken(shop.at(0))).toMatchObject({ kind: "retry", retryAfterMs: 2 * MINUTE });
  });

  it("10102 again after a refresh: the time until a refresh is allowed again", async () => {
    const shop = store(openPlatform({ get: [EXPIRED], refresh: [REFRESHED] }).http);
    await ninetyNineFoodStoreToken(shop.at(0));
    expect(await ninetyNineFoodStoreToken(shop.at(30 * SECOND))).toMatchObject({ kind: "retry", retryAfterMs: 90 * SECOND });
  });

  it("[guard] an errno with no known time names none", async () => {
    const shop = store(openPlatform({ get: [BUSY] }).http);
    expect(await ninetyNineFoodStoreToken(shop.at(0))).not.toHaveProperty("retryAfterMs");
  });

  it("[guard] a refusal names none", async () => {
    const shop = store(openPlatform({ get: [answer(14106, "wrong secret")] }).http);
    expect(await ninetyNineFoodStoreToken(shop.at(0))).not.toHaveProperty("retryAfterMs");
  });
});

/**
 * 99Food as FUT-6196 recorded it, on a clock: one `get` per 30 s, and a token
 * that lives {@link LIFE} once a refresh made it. The store starts with an
 * expired token, and its first `failedRefreshes` refreshes fail.
 */
function limitedPlatform(clock: { ms: number }, failedRefreshes: number) {
  const state = { token: "", expiresAt: 0, getOpensAt: 0, failuresLeft: failedRefreshes, issued: 0 };
  const get = () => {
    if (clock.ms < state.getOpensAt) return answer(10004, "too many requests");
    state.getOpensAt = clock.ms + 30 * SECOND;
    return clock.ms < state.expiresAt ? tokenAnswer(state.token, state.expiresAt) : EXPIRED;
  };
  const refresh = () => {
    if (state.failuresLeft > 0) {
      state.failuresLeft -= 1;
      return BUSY;
    }
    state.issued += 1;
    state.token = `tok-${state.issued}`;
    state.expiresAt = clock.ms + LIFE;
    return REFRESHED;
  };
  return scriptedHttp((request) => {
    if (request.url.endsWith("/authtoken/get")) return get();
    if (request.url.endsWith("/authtoken/refresh")) return refresh();
    return answer(0, "ok");
  });
}

/** The 99Food adapter, its fetch and its confirm made as the store on the Open Platform. */
function openPlatformAdapter(): MarketplaceAdapter {
  const call = async (ctx: Parameters<typeof ninetyNineFoodStoreCall>[0], request: NinetyNineFoodRequest): Promise<OutboundResult> => {
    const said = await ninetyNineFoodStoreCall(ctx, request);
    if (said.kind === "ok") return { kind: "accepted" };
    return said.kind === "errno" ? { kind: "refused", status: 0, message: said.message } : said;
  };
  return {
    ...createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_EN_US }),
    fetchOrder: async (ctx, { externalOrderId }) => {
      const said = await call(ctx, { method: "GET", path: "/v1/order/order/detail", fields: { order_id: externalOrderId } });
      if (said.kind !== "accepted") return said;
      const order = normalizeOpenDeliveryOrder(specOrder(externalOrderId), { missingStreetNumber: "n/a" });
      return order ? { kind: "order", order } : { kind: "refused", status: 0, message: "unreadable order" };
    },
    confirm: (ctx, order) => call(ctx, { method: "POST", path: "/v1/order/order/confirm", fields: { order_id: order.externalOrderId } }),
  };
}

/** A connected store on that platform; `secondWorker` is another process over the same rows. */
async function mounted(failedRefreshes = 0) {
  const clock = { ms: 0 };
  const http = limitedPlatform(clock, failedRefreshes);
  const h = createHarness({ http, adapters: [openPlatformAdapter()] });
  const start = h.clock.at.getTime();
  clock.ms = start;
  await h.connect(PROVIDER);
  h.patchIntegration({ externalMerchantId: SPEC_MERCHANT_ID });
  const workers = [h];
  const at = (ms: number): void => {
    clock.ms = start + ms;
    for (const worker of workers) worker.setNow(new Date(clock.ms));
  };
  /** The same database, with its own token cache and its own pace. */
  const secondWorker = (): Harness => {
    const other = createHarness({ http, adapters: [openPlatformAdapter()], store: { db: h.memory.db, transaction: h.memory.transaction } });
    workers.push(other);
    at(clock.ms - start);
    return other;
  };
  const errors = () => workers.flatMap((worker) => worker.logged.filter((line) => line.level === "error"));
  return { h, at, secondWorker, errors };
}

/** An order announced, its fetch queued. */
async function announced(failedRefreshes = 0) {
  const subject = await mounted(failedRefreshes);
  const { h } = subject;
  const payload = foodEvent("orderNew");
  const event = h.engine.normalize(PROVIDER, payload);
  if (!event) throw new Error("did not normalize");
  await h.engine.deliver({ clientId: TENANT, event, payload, settings: { autoAccept: false, ackSlaSeconds: 300 } });
  const fetchJob = (): FetchOrderJobPayload =>
    h.queued.filter((job) => job.name === MARKETPLACE_FETCH_ORDER_JOB).at(-1)!.payload as FetchOrderJobPayload;
  const inbox = () => h.memory.tables.marketplaceInboxEvent.rows[0]!;
  return { ...subject, fetchJob, inbox };
}

/** An order the store has just accepted, its confirm owed. */
async function accepted(failedRefreshes = 0) {
  const subject = await mounted(failedRefreshes);
  const { h } = subject;
  const orderId = "order-9";
  await h.seedAcceptance({
    clientId: TENANT,
    orderId,
    provider: PROVIDER,
    externalOrderId: SPEC_ORDER_ID,
    externalDisplayId: "12345",
    status: "ACCEPTED",
    acknowledgedAt: h.clock.at,
    confirmFailedAt: null,
    confirmedAt: null,
  });
  const run = (attempt: Attempt) => h.engine.runOutbound({ clientId: TENANT, orderId, action: "confirm" }, attempt);
  return { ...subject, run, row: () => h.acceptance(orderId)! };
}

describe("a job that finds the store's token expired, in a process that knows none", () => {
  it("fetch-order: the order is fetched on the next attempt, with no FAILED stamp and no error", async () => {
    const { h, at, fetchJob, inbox, errors } = await announced();
    const run = (attempt: Attempt) => h.engine.runFetchOrder(fetchJob(), attempt);
    const { outcome, endedAt } = await throughQueue({ backoffMs: FETCH_BACKOFF_MS, run, at });
    expect(outcome.kind).toBe("ingested");
    expect(endedAt).toBe(30 * SECOND);
    expect(inbox()).toMatchObject({ status: "PROCESSED", attempts: 2 });
    expect(errors()).toEqual([]);
  });

  it("fetch-order: the next attempt runs in another process, which reads the token the first one asked for", async () => {
    const { h, at, secondWorker, fetchJob, inbox, errors } = await announced();
    const other = secondWorker();
    const run = (attempt: Attempt) => (attempt.attempt === 2 ? other : h).engine.runFetchOrder(fetchJob(), attempt);
    const { outcome } = await throughQueue({ backoffMs: FETCH_BACKOFF_MS, run, at });
    expect(outcome.kind).toBe("ingested");
    expect(inbox()).toMatchObject({ status: "PROCESSED" });
    expect(errors()).toEqual([]);
  });

  it("[guard] confirm: the order is confirmed on the next attempt, with no error", async () => {
    const { at, run, row, errors } = await accepted();
    const { outcome, endedAt } = await throughQueue({ backoffMs: OUTBOUND_BACKOFF_MS, run, at });
    expect(outcome.kind).toBe("done");
    expect(endedAt).toBe(30 * SECOND);
    expect(row().confirmFailedAt).toBeNull();
    expect(errors()).toEqual([]);
  });
});

describe("a refresh that failed: no token for the 2 minutes until the next one, and 30 s more to read it", () => {
  it("confirm: the job waits for the refresh, and the order is confirmed on its third attempt", async () => {
    const { at, run, row, errors } = await accepted(1);
    const { outcome, endedAt } = await throughQueue({ backoffMs: OUTBOUND_BACKOFF_MS, run, at });
    expect(outcome.kind).toBe("done");
    // 120 s for the refresh, then the job's own second backoff, longer than the get's 30 s.
    expect(endedAt).toBe(180 * SECOND);
    expect(row().confirmFailedAt).toBeNull();
    expect(errors()).toEqual([]);
  });

  it("[guard] fetch-order: the first job fails as today, and a reconcile pass brings the order in, inside the attempt bound", async () => {
    const { h, at, fetchJob, inbox } = await announced(1);
    const runFrom = async (startMs: number): Promise<string> => {
      at(startMs);
      const run = (attempt: Attempt) => h.engine.runFetchOrder(fetchJob(), attempt);
      return (await throughQueue({ backoffMs: FETCH_BACKOFF_MS, run, at, startMs })).outcome.kind;
    };
    const ends = [await runFrom(0)];
    // `reconcile-inbox` runs every five minutes.
    for (let pass = 5 * MINUTE; pass <= 30 * MINUTE && inbox().status !== "PROCESSED"; pass += 5 * MINUTE) {
      at(pass);
      const owed = await h.engine.retryable();
      for (const event of owed) await h.engine.reprocess(event);
      if (owed.length > 0) ends.push(await runFrom(pass));
    }
    expect(ends).toEqual(["failed", "failed", "ingested"]);
    expect(h.created).toHaveLength(1);
  });
});
