import { describe, expect, it } from "vitest";

import type { LogisticsStep } from "../core/logistics";
import { OutboundRetryError } from "../core/outbound";
import { OUTBOUND_STALE_MS } from "../core/outbound-sweep";
import type { OutboundJobPayload } from "../core/outbound-queue";
import { TENANT, createHarness, deliverIfood, ifoodPlaced, scriptedHttp, type Harness } from "./harness";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness inside the case; its engine, database and
   queue are local to it. */

/**
 * FUT-6166: the store's own courier reported to iFood's Logistics module. The
 * host says a step happened (`informLogistics`, one enqueue); the outbound
 * job, action `logistics`, sends every step still owed up to it, in order,
 * on the Logistics app's credentials, each under its own claim row.
 */

const TOKEN = { status: 200, body: JSON.stringify({ accessToken: "tok-l", expiresIn: 3600 }) };
const FIRST = { attempt: 1, maxAttempts: 3 };
const LAST = { attempt: 3, maxAttempts: 3 };
const LOGISTICS_APP = { clientId: "logistics-app", clientSecret: "l-secret", webhookSecret: null };
const DRIVER = { name: "Zé", phone: "11988887777", vehicle: "MOTORCYCLE" as const };

function iFood(answer: (action: string) => { status: number; body: string } = () => ({ status: 202, body: "" })) {
  return scriptedHttp((request) => (request.url.endsWith("/token") ? TOKEN : answer(request.url.split("/").at(-1) ?? "")));
}

const job = (orderId: string, logisticsStep: LogisticsStep, claimKey = "k1"): OutboundJobPayload => ({
  clientId: TENANT,
  orderId,
  action: "logistics",
  logisticsStep,
  claimKey,
});

function harness(http: ReturnType<typeof scriptedHttp>, options: { app?: boolean; driver?: boolean | "throws" } = {}): Harness {
  return createHarness({
    http,
    ...(options.app === false ? {} : { logisticsCredentials: () => LOGISTICS_APP }),
    logisticsDriver: () => {
      if (options.driver === "throws") throw new Error("the host's database is down");
      return options.driver === false ? null : DRIVER;
    },
  });
}

async function acceptedOrder(h: Harness, deliveredBy: "MERCHANT" | "MARKETPLACE" = "MERCHANT"): Promise<string> {
  await h.connect();
  const outcome = await deliverIfood(h, ifoodPlaced("ext-1"));
  if (outcome.kind !== "ingested") throw new Error(outcome.kind);
  await h.engine.decide({ clientId: TENANT, orderId: outcome.orderId, decision: "ACCEPT" });
  h.patchAcceptance(outcome.orderId, { deliveredBy, confirmedAt: h.clock.at });
  return outcome.orderId;
}

const logisticsCalls = (http: ReturnType<typeof scriptedHttp>) =>
  http.requests.filter((r) => r.url.includes("/logistics/v1.0/")).map((r) => r.url.split("/").at(-1));

const rows = (h: Harness) =>
  h.memory.tables.marketplaceStatusUpdate.rows.filter((row) => String(row.step).startsWith("LOGISTICS_")).map((row) => `${row.step}:${row.state}`);

describe("informLogistics", () => {
  it("holds the job for the host's undo window", async () => {
    const h = harness(iFood());
    expect(await h.engine.informLogistics({ clientId: TENANT, orderId: "o1", step: "DISPATCHED", at: new Date(5), delayMs: 15_000 })).toBe(true);
    expect(h.enqueued.at(-1)).toMatchObject({ delayMs: 15_000 });
  });

  it("queues one logistics job under the move's own key", async () => {
    const h = createHarness();
    const at = new Date("2026-12-03T12:00:00.000Z");

    expect(await h.engine.informLogistics({ clientId: TENANT, orderId: "o1", step: "ARRIVED_AT_ORIGIN", at })).toBe(true);
    const [queued] = h.enqueued;
    expect(h.enqueued).toHaveLength(1);
    expect(queued?.name).toBe("marketplace.outbound");
    expect(queued?.payload).toEqual({ clientId: TENANT, orderId: "o1", action: "logistics", logisticsStep: "ARRIVED_AT_ORIGIN", claimKey: `ARRIVED_AT_ORIGIN:${at.getTime()}` });
    expect(queued?.dedupeKey).toMatch(/:logistics:ARRIVED_AT_ORIGIN:o1:/);
  });

  it("never throws: a refusing queue answers false", async () => {
    const h = createHarness({ queueDown: true });
    expect(await h.engine.informLogistics({ clientId: TENANT, orderId: "o1", step: "DISPATCHED", at: new Date(1) })).toBe(false);
  });
});

describe("the logistics job", () => {
  it("assignment sends assignDriver and the two origin steps, in order, with the Logistics app's token", async () => {
    const http = iFood();
    const h = harness(http);
    const orderId = await acceptedOrder(h);

    expect(await h.engine.runOutbound(job(orderId, "ARRIVED_AT_ORIGIN"), FIRST)).toEqual({ kind: "done", action: "logistics" });
    expect(logisticsCalls(http)).toEqual(["assignDriver", "goingToOrigin", "arrivedAtOrigin"]);
    const grant = http.requests.find((r) => r.url.endsWith("/token") && (r.body ?? "").includes("logistics-app"));
    expect(grant).toBeDefined();
    expect(JSON.parse(http.requests.find((r) => r.url.endsWith("/assignDriver"))?.body ?? "")).toMatchObject({ workerName: "Zé", workerVehicleType: "MOTORCYCLE" });
    expect(rows(h)).toEqual(["LOGISTICS_ASSIGNED:SENT", "LOGISTICS_GOING_TO_ORIGIN:SENT", "LOGISTICS_ARRIVED_AT_ORIGIN:SENT"]);
  });

  it("a store that authorized the Logistics app after its token was bought is served with a new one (FUT-9608)", async () => {
    const bought: string[] = [];
    const served = new Set<string>(["Bearer tok-1", "Bearer tok-2"]);
    const http = scriptedHttp((request) => {
      if (request.url.endsWith("/token")) {
        bought.push(`tok-${bought.length + 1}`);
        return { status: 200, body: JSON.stringify({ accessToken: bought.at(-1), expiresIn: 21_600 }) };
      }
      if (!request.url.includes("/logistics/")) return { status: 202, body: "" };
      return { status: served.has(request.headers.Authorization ?? "") ? 202 : 403, body: "" };
    });
    const h = harness(http);
    const orderId = await acceptedOrder(h);
    await h.engine.runOutbound(job(orderId, "ARRIVED_AT_ORIGIN", "k1"), FIRST);
    const next = `tok-${bought.length + 1}`;
    served.clear();
    served.add(`Bearer ${next}`);
    h.setNow(new Date(h.clock.at.getTime() + 60_000));

    expect(await h.engine.runOutbound(job(orderId, "DISPATCHED", "k2"), FIRST)).toEqual({ kind: "done", action: "logistics" });
    expect(rows(h)).toContain("LOGISTICS_DISPATCHED:SENT");
    expect(bought.at(-1)).toBe(next);
  });

  it("a later step sends only what is still owed, and a repeated move sends nothing", async () => {
    const http = iFood();
    const h = harness(http);
    const orderId = await acceptedOrder(h);
    await h.engine.runOutbound(job(orderId, "ARRIVED_AT_ORIGIN", "k1"), FIRST);

    await h.engine.runOutbound(job(orderId, "DISPATCHED", "k2"), FIRST);
    await h.engine.runOutbound(job(orderId, "DISPATCHED", "k3"), FIRST);

    expect(logisticsCalls(http)).toEqual(["assignDriver", "goingToOrigin", "arrivedAtOrigin", "dispatch"]);
  });

  it("a departure with no assignment told first sends the whole chain", async () => {
    const http = iFood();
    const h = harness(http);
    const orderId = await acceptedOrder(h);

    await h.engine.runOutbound(job(orderId, "ARRIVED_AT_DESTINATION"), FIRST);

    expect(logisticsCalls(http)).toEqual(["assignDriver", "goingToOrigin", "arrivedAtOrigin", "dispatch", "arrivedAtDestination"]);
  });

  it.each<[string, { deliveredBy?: "MARKETPLACE"; app?: boolean }]>([
    ["the marketplace's own fleet carries it", { deliveredBy: "MARKETPLACE" }],
    ["no Logistics app is configured", { app: false }],
  ])("sends nothing when %s", async (_why, setup) => {
    const http = iFood();
    const h = harness(http, setup);
    const orderId = await acceptedOrder(h, setup.deliveredBy ?? "MERCHANT");

    expect((await h.engine.runOutbound(job(orderId, "DISPATCHED"), FIRST)).kind).toBe("skipped");
    expect(logisticsCalls(http)).toEqual([]);
    expect(rows(h)).toEqual([]);
  });

  it("a final refusal fails the step and stops the chain", async () => {
    const http = iFood((action) => (action === "goingToOrigin" ? { status: 409, body: "" } : { status: 202, body: "" }));
    const h = harness(http);
    const orderId = await acceptedOrder(h);

    expect((await h.engine.runOutbound(job(orderId, "DISPATCHED"), FIRST)).kind).toBe("failed");
    expect(logisticsCalls(http)).toEqual(["assignDriver", "goingToOrigin"]);
    expect(rows(h)).toEqual(["LOGISTICS_ASSIGNED:SENT", "LOGISTICS_GOING_TO_ORIGIN:FAILED"]);

    expect((await h.engine.runOutbound(job(orderId, "ARRIVED_AT_DESTINATION", "k2"), FIRST)).kind).toBe("failed");
    expect(logisticsCalls(http)).toHaveLength(2);
  });

  it("a 5xx is retried and the same run's claim calls again; the last attempt fails it", async () => {
    let answers = 0;
    const http = iFood((action) => (action === "assignDriver" && answers++ === 0 ? { status: 503, body: "" } : { status: 202, body: "" }));
    const h = harness(http);
    const orderId = await acceptedOrder(h);

    await expect(h.engine.runOutbound(job(orderId, "ASSIGNED"), FIRST)).rejects.toBeInstanceOf(OutboundRetryError);
    expect(rows(h)).toEqual(["LOGISTICS_ASSIGNED:SENDING"]);
    expect(await h.engine.runOutbound(job(orderId, "ASSIGNED"), FIRST)).toEqual({ kind: "done", action: "logistics" });

    const down = iFood(() => ({ status: 503, body: "" }));
    const h2 = harness(down);
    const second = await acceptedOrder(h2);
    expect((await h2.engine.runOutbound(job(second, "ASSIGNED"), LAST)).kind).toBe("failed");
    expect(rows(h2)).toEqual(["LOGISTICS_ASSIGNED:FAILED"]);
  });

  it("waits while another run holds a step's claim", async () => {
    const http = iFood();
    const h = harness(http);
    const orderId = await acceptedOrder(h);
    await h.seedStatus({ orderId, step: "LOGISTICS_ASSIGNED", source: "STORE", state: "SENDING", claimKey: "other" });

    await expect(h.engine.runOutbound(job(orderId, "DISPATCHED"), FIRST)).rejects.toBeInstanceOf(OutboundRetryError);
    expect((await h.engine.runOutbound(job(orderId, "DISPATCHED"), LAST)).kind).toBe("skipped");
    expect(logisticsCalls(http)).toEqual([]);
  });

  it("skips, claiming nothing, when the host names no courier now (a dispatch undone)", async () => {
    const http = iFood();
    const h = harness(http, { driver: false });
    const orderId = await acceptedOrder(h);

    expect((await h.engine.runOutbound(job(orderId, "DISPATCHED"), FIRST)).kind).toBe("skipped");
    expect(logisticsCalls(http)).toEqual([]);
    expect(rows(h)).toEqual([]);
  });

  it.each<[string, Record<string, unknown>]>([
    ["the order is not ACCEPTED", { status: "CANCELED" }],
    ["a cancellation request stands", { cancellationStatus: "PENDING" }],
    ["the store's confirm failed", { confirmedAt: null, confirmFailedAt: new Date(0) }],
  ])("sends nothing when %s", async (_why, patch) => {
    const http = iFood();
    const h = harness(http);
    const orderId = await acceptedOrder(h);
    h.patchAcceptance(orderId, patch);

    expect((await h.engine.runOutbound(job(orderId, "DISPATCHED"), FIRST)).kind).toBe("skipped");
    expect(logisticsCalls(http)).toEqual([]);
    expect(rows(h)).toEqual([]);
  });

  it("waits for the store's confirm to reach iFood before the first step", async () => {
    const http = iFood();
    const h = harness(http);
    const orderId = await acceptedOrder(h);
    h.patchAcceptance(orderId, { confirmedAt: null });

    await expect(h.engine.runOutbound(job(orderId, "ASSIGNED"), FIRST)).rejects.toBeInstanceOf(OutboundRetryError);
    expect(logisticsCalls(http)).toEqual([]);
  });

  it("a throw on the last attempt fails every claim the run holds", async () => {
    const http = iFood();
    const h = harness(http, { driver: "throws" });
    const orderId = await acceptedOrder(h);
    // An earlier attempt of this same run claimed ASSIGNED before the host's read began to throw.
    await h.seedStatus({ orderId, step: "LOGISTICS_ASSIGNED", source: "STORE", state: "SENDING", claimKey: "k1" });

    expect(await h.engine.runOutbound(job(orderId, "DISPATCHED"), LAST)).toMatchObject({ kind: "failed", action: "logistics" });
    expect(rows(h)).toEqual(["LOGISTICS_ASSIGNED:FAILED"]);
    expect(logisticsCalls(http)).toEqual([]);
  });

  it("on its last attempt a waiting run leaves its own step owed, for the sweep", async () => {
    const http = iFood();
    const h = harness(http);
    const orderId = await acceptedOrder(h);
    await h.seedStatus({ orderId, step: "LOGISTICS_ASSIGNED", source: "STORE", state: "SENDING", claimKey: "other" });

    expect((await h.engine.runOutbound(job(orderId, "ARRIVED_AT_DESTINATION", "mine"), LAST)).kind).toBe("skipped");
    expect(rows(h)).toEqual(["LOGISTICS_ASSIGNED:SENDING", "LOGISTICS_ARRIVED_AT_DESTINATION:SENDING"]);
  });
});

describe("the outbound sweep and a stale Logistics claim", () => {
  it("re-queues it as a logistics job up to its own step, under the fresh key", async () => {
    const http = iFood();
    const h = harness(http);
    const orderId = await acceptedOrder(h);
    await h.seedStatus({ orderId, step: "LOGISTICS_DISPATCHED", source: "STORE", state: "SENDING", ageMs: OUTBOUND_STALE_MS + 1_000, claimKey: "old" });
    h.enqueued.length = 0;

    expect((await h.engine.sweepOutbound()).requeued).toBe(1);
    const [queued] = h.enqueued;
    expect(queued?.payload).toMatchObject({ orderId, action: "logistics", logisticsStep: "DISPATCHED" });

    // The re-queued job sends the whole chain, the swept step under its taken-over claim.
    expect(await h.engine.runOutbound(queued!.payload as OutboundJobPayload, FIRST)).toEqual({ kind: "done", action: "logistics" });
    expect(logisticsCalls(http)).toEqual(["assignDriver", "goingToOrigin", "arrivedAtOrigin", "dispatch"]);
  });

  it("two stale claims of one order taken in one pass send each step once", async () => {
    const http = iFood();
    const h = harness(http);
    const orderId = await acceptedOrder(h);
    const stale = { orderId, source: "STORE", state: "SENDING", ageMs: OUTBOUND_STALE_MS + 1_000 } as const;
    await h.seedStatus({ ...stale, step: "LOGISTICS_ASSIGNED", claimKey: "dead-run" });
    await h.seedStatus({ ...stale, step: "LOGISTICS_DISPATCHED", claimKey: "waiting-run" });
    h.enqueued.length = 0;

    expect((await h.engine.sweepOutbound()).requeued).toBe(2);
    // The two re-queued jobs run at once, as two workers would take them.
    await Promise.all(h.enqueued.map((queued) => h.engine.runOutbound(queued.payload as OutboundJobPayload, LAST)));

    expect(logisticsCalls(http).filter((call) => call === "assignDriver")).toEqual(["assignDriver"]);
  });

  it("a re-queued step behind a FAILED one is failed, not left owed", async () => {
    const http = iFood();
    const h = harness(http);
    const orderId = await acceptedOrder(h);
    await h.seedStatus({ orderId, step: "LOGISTICS_ASSIGNED", source: "STORE", state: "FAILED", claimKey: "earlier" });
    await h.seedStatus({ orderId, step: "LOGISTICS_DISPATCHED", source: "STORE", state: "SENDING", claimKey: "swept" });

    expect((await h.engine.runOutbound(job(orderId, "DISPATCHED", "swept"), FIRST)).kind).toBe("failed");
    expect(rows(h)).toEqual(["LOGISTICS_ASSIGNED:FAILED", "LOGISTICS_DISPATCHED:FAILED"]);
    expect(logisticsCalls(http)).toEqual([]);
  });

  it("sends the later steps once ASSIGNED went, even when the host names no courier now", async () => {
    const http = iFood();
    const h = harness(http, { driver: false });
    const orderId = await acceptedOrder(h);
    for (const step of ["ASSIGNED", "GOING_TO_ORIGIN", "ARRIVED_AT_ORIGIN", "DISPATCHED"]) {
      await h.seedStatus({ orderId, step: `LOGISTICS_${step}`, source: "STORE", state: "SENT", claimKey: "earlier" });
    }

    expect((await h.engine.runOutbound(job(orderId, "ARRIVED_AT_DESTINATION"), FIRST)).kind).toBe("done");
    expect(logisticsCalls(http)).toEqual(["arrivedAtDestination"]);
  });

  it("a run whose courier is gone lets go of the claims it held, so a later dispatch sends", async () => {
    const http = iFood();
    const h = harness(http, { driver: false });
    const orderId = await acceptedOrder(h);
    await h.seedStatus({ orderId, step: "LOGISTICS_DISPATCHED", source: "STORE", state: "SENDING", claimKey: "swept" });

    expect((await h.engine.runOutbound(job(orderId, "DISPATCHED", "swept"), FIRST)).kind).toBe("skipped");
    expect(rows(h)).toEqual([]);
  });
});

