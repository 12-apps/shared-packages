import { describe, expect, it } from "vitest";

import { OUTBOUND_STALE_MS } from "../core/outbound-sweep";
import type { OutboundJobPayload } from "../core/outbound-queue";
import { TENANT, createHarness, deliverIfood, ifoodEvent, ifoodPlaced, scriptedHttp, type Harness } from "./harness";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness inside the case; its engine, database and
   queue are local to it. */

/**
 * The steps held for the store's confirm (FUT-7708, N5), on iFood: the status
 * and the Logistics jobs share one rule, and iFood's own word that it has the
 * order (CFM) releases them as our confirm does.
 */

const FIRST = { attempt: 1, maxAttempts: 3 };
const LAST = { attempt: 3, maxAttempts: 3 };
const APP = { clientId: "logistics-app", clientSecret: "l-secret", webhookSecret: null };

const iFood = () =>
  scriptedHttp((request) =>
    request.url.endsWith("/token") ? { status: 200, body: JSON.stringify({ accessToken: "tok", expiresIn: 3600 }) } : { status: 202, body: "" },
  );

/** An order the store delivers, accepted here, its confirm still owed. */
async function owed(options: { driver?: () => boolean; holds?: () => boolean; http?: ReturnType<typeof iFood> } = {}) {
  const http = options.http ?? iFood();
  const h = createHarness({
    http,
    selectedColumnsOnly: true,
    dedupeQueue: true,
    lifecycle: ["moved"],
    statusHolds: options.holds ?? (() => true),
    logisticsCredentials: () => APP,
    logisticsDriver: () => (options.driver?.() === false ? null : { name: "Test Courier", phone: "11900000000", vehicle: "BICYCLE" }),
  });
  await h.connect();
  const outcome = await deliverIfood(h, ifoodPlaced("ext-1"));
  if (outcome.kind !== "ingested") throw new Error(outcome.kind);
  await h.engine.decide({ clientId: TENANT, orderId: outcome.orderId, decision: "ACCEPT" });
  h.patchAcceptance(outcome.orderId, { deliveredBy: "MERCHANT" });
  return { h, http, orderId: outcome.orderId };
}

const rows = (h: Harness) => h.memory.tables.marketplaceStatusUpdate.rows.map((row) => `${String(row.step)} ${String(row.state)}`);
const calls = (http: ReturnType<typeof scriptedHttp>) =>
  http.requests.map((request) => request.url.split("/").at(-1) ?? "").filter((word) => word !== "token" && word !== "cancellationReasons");

const ready = (orderId: string): OutboundJobPayload => ({ clientId: TENANT, orderId, action: "status", step: "READY", claimKey: "k1" });
const confirm = (orderId: string): OutboundJobPayload => ({ clientId: TENANT, orderId, action: "confirm" });
const atOrigin = (orderId: string): OutboundJobPayload => ({
  clientId: TENANT,
  orderId,
  action: "logistics",
  logisticsStep: "ARRIVED_AT_ORIGIN",
  claimKey: "k1",
});

/** Run once every status and Logistics job queued since `from`. */
async function runReleased(h: Harness, from: number): Promise<string[]> {
  const kinds: string[] = [];
  for (const { payload } of h.queued.slice(from)) {
    const job = payload as OutboundJobPayload;
    if (job.action === "status" || job.action === "logistics") kinds.push((await h.engine.runOutbound(job, FIRST)).kind);
  }
  return kinds;
}

describe("a step held for the confirm", () => {
  it.each([
    ["status", ready, ["readyToPickup"]],
    ["logistics", atOrigin, ["assignDriver", "goingToOrigin", "arrivedAtOrigin"]],
  ] as const)("[N5] the %s job's last attempt before the confirm: told once, after it", async (_name, job, sent) => {
    const { h, http, orderId } = await owed();
    expect(await h.engine.runOutbound(job(orderId), LAST)).toEqual({ kind: "skipped", reason: "the store's confirm has not reached the marketplace" });
    expect(calls(http)).toEqual([]);
    const from = h.queued.length;

    await h.engine.runOutbound(confirm(orderId), FIRST);

    expect(await runReleased(h, from)).toEqual(["done"]);
    expect(calls(http)).toEqual(["confirm", ...sent]);
    expect(rows(h).every((row) => row.endsWith(" SENT"))).toBe(true);
  });

  it.each([
    ["status", ready],
    ["logistics", atOrigin],
  ] as const)("[N5] the confirm fails: the %s step is let go", async (_name, job) => {
    const { h, http, orderId } = await owed();
    await h.engine.runOutbound(job(orderId), LAST);
    expect(rows(h)).toHaveLength(1);
    const from = h.queued.length;
    h.patchIntegration({ credentials: null });

    expect((await h.engine.runOutbound(confirm(orderId), LAST)).kind).toBe("failed");

    expect(rows(h)).toEqual([]);
    expect(await runReleased(h, from)).toEqual([]);
    expect(calls(http)).toEqual([]);
  });

  it("[N5] iFood says it has the order (CFM): the held step is told", async () => {
    const { h, http, orderId } = await owed();
    await h.engine.runOutbound(ready(orderId), LAST);
    const from = h.queued.length;

    await deliverIfood(h, ifoodEvent("ext-1", "CFM"));

    expect(await runReleased(h, from)).toEqual(["done"]);
    expect(calls(http)).toEqual(["readyToPickup"]);
  });

  it("[N5] a step the order no longer holds when the confirm goes through is not told, and can be told later", async () => {
    let holds = true;
    const { h, http, orderId } = await owed({ holds: () => holds });
    await h.engine.runOutbound(ready(orderId), LAST);
    const from = h.queued.length;
    holds = false;
    await h.engine.runOutbound(confirm(orderId), FIRST);

    expect(await runReleased(h, from)).toEqual(["skipped"]);
    expect(rows(h)).toEqual([]);

    holds = true;
    expect((await h.engine.runOutbound({ ...ready(orderId), claimKey: "k2" }, FIRST)).kind).toBe("done");
    expect(calls(http)).toEqual(["confirm", "readyToPickup"]);
  });

  it("[N5] nothing is held for a step the order does not hold, or with no courier", async () => {
    const { h, orderId } = await owed({ holds: () => false, driver: () => false });

    expect((await h.engine.runOutbound(ready(orderId), LAST)).kind).toBe("skipped");
    expect((await h.engine.runOutbound(atOrigin(orderId), LAST)).kind).toBe("skipped");
    expect(rows(h)).toEqual([]);
  });
});

/** A READY held for the confirm, then released by it: the job the release queued. */
async function released(http = iFood()) {
  const seat = await owed({ http });
  await seat.h.engine.runOutbound(ready(seat.orderId), LAST);
  const from = seat.h.queued.length;
  await seat.h.engine.runOutbound(confirm(seat.orderId), FIRST);
  const job = seat.h.queued.slice(from).map(({ payload }) => payload as OutboundJobPayload).find((payload) => payload.action === "status");
  if (!job) throw new Error("the held step was not released");
  return { ...seat, job };
}

describe("the marketplace announces the step while it is held", () => {
  const step = (orderId: string, name: "READY" | "DISPATCHED"): OutboundJobPayload => ({ ...ready(orderId), step: name });

  it("[N5] iFood's DSP is followed, and neither the dispatch nor the ready before it is told after the confirm", async () => {
    const { h, http, orderId } = await owed();
    await h.engine.runOutbound(step(orderId, "READY"), LAST);
    await h.engine.runOutbound(step(orderId, "DISPATCHED"), LAST);

    expect(await deliverIfood(h, ifoodEvent("ext-1", "DSP"))).toEqual({ kind: "moved", orderId, lifecycle: "DISPATCHED" });

    expect(h.lifecycleCalls).toHaveLength(1);
    expect(rows(h)).toEqual(["DISPATCHED NOTED"]);
    const from = h.queued.length;
    await h.engine.runOutbound(confirm(orderId), FIRST);
    expect(await runReleased(h, from)).toEqual([]);
    expect(calls(http)).toEqual(["confirm"]);
  });

  it("[N5] iFood's DSP leaves the courier's own steps held: they are told after the confirm", async () => {
    const { h, http, orderId } = await owed();
    await h.engine.runOutbound(atOrigin(orderId), LAST);
    await deliverIfood(h, ifoodEvent("ext-1", "DSP"));
    const from = h.queued.length;

    await h.engine.runOutbound(confirm(orderId), FIRST);

    expect(await runReleased(h, from)).toEqual(["done"]);
    expect(calls(http)).toEqual(["confirm", "assignDriver", "goingToOrigin", "arrivedAtOrigin"]);
  });

  it("[N5] iFood's CLT (its own courier has the bag) drops the held ready", async () => {
    const { h, http, orderId } = await owed();
    h.patchAcceptance(orderId, { deliveredBy: "MARKETPLACE" });
    await h.engine.runOutbound(ready(orderId), LAST);

    expect(await deliverIfood(h, ifoodEvent("ext-1", "CLT"))).toEqual({ kind: "moved", orderId, lifecycle: "COLLECTED" });

    expect(rows(h)).toEqual(["HANDED_OVER NOTED"]);
    const from = h.queued.length;
    await h.engine.runOutbound(confirm(orderId), FIRST);
    expect(await runReleased(h, from)).toEqual([]);
    expect(calls(http)).toEqual(["confirm"]);
  });

  it("[N5] iFood's CON drops every held step, the courier's too", async () => {
    const { h, http, orderId } = await owed();
    await h.engine.runOutbound(ready(orderId), LAST);
    await h.engine.runOutbound(atOrigin(orderId), LAST);

    await deliverIfood(h, ifoodEvent("ext-1", "CON"));

    expect(rows(h)).toEqual(["CONCLUDED NOTED"]);
    const from = h.queued.length;
    await h.engine.runOutbound(confirm(orderId), FIRST);
    expect(await runReleased(h, from)).toEqual([]);
    expect(calls(http)).toEqual(["confirm"]);
  });

  it("[N5] [guard] a step already sent still makes DSP its echo", async () => {
    const { h, orderId } = await owed();
    await h.engine.runOutbound(confirm(orderId), FIRST);
    await h.engine.runOutbound(step(orderId, "DISPATCHED"), FIRST);

    expect(await deliverIfood(h, ifoodEvent("ext-1", "DSP"))).toEqual({ kind: "ignored", reason: "echo of our DISPATCHED" });
    expect(h.lifecycleCalls).toEqual([]);
  });
});

/** Something one side waits for and the other lets through. */
function gate() {
  const waiting: (() => void)[] = [];
  const passed = new Promise<void>((resolve) => waiting.push(resolve));
  return { passed, open: () => waiting.forEach((go) => go()) };
}

describe("a held step is never sent twice, and never lost", () => {
  it("[N5] our confirm answers while the step CFM released is being sent: one call", async () => {
    const gates = { confirm: gate(), ready: gate(), sending: gate() };
    const http = scriptedHttp(async (request) => {
      if (request.url.endsWith("/token")) return { status: 200, body: JSON.stringify({ accessToken: "tok", expiresIn: 3600 }) };
      if (request.url.endsWith("/confirm")) await gates.confirm.passed;
      if (request.url.endsWith("/readyToPickup")) {
        gates.sending.open();
        await gates.ready.passed;
      }
      return { status: 202, body: "" };
    });
    const { h, orderId } = await owed({ http });
    await h.engine.runOutbound(ready(orderId), LAST);
    const from = h.queued.length;
    const confirming = h.engine.runOutbound(confirm(orderId), FIRST);
    await deliverIfood(h, ifoodEvent("ext-1", "CFM"));
    const sending = runReleased(h, from);
    await gates.sending.passed;

    gates.confirm.open();
    await confirming;
    const after = h.queued.length;
    gates.ready.open();
    await sending;

    await runReleased(h, after);
    expect(calls(http).filter((call) => call === "readyToPickup")).toHaveLength(1);
    expect(rows(h)).toEqual(["READY SENT"]);
  });

  it("[N5] the queue runs the released job again after it was sent: the SENT row stays, and the step is not sent again", async () => {
    const { h, http, orderId, job } = await released();
    expect((await h.engine.runOutbound(job, FIRST)).kind).toBe("done");

    expect((await h.engine.runOutbound(job, FIRST)).kind).toBe("skipped");

    expect(rows(h)).toEqual(["READY SENT"]);
    expect((await h.engine.runOutbound({ ...ready(orderId), claimKey: "k2" }, FIRST)).kind).toBe("skipped");
    expect(calls(http)).toEqual(["confirm", "readyToPickup"]);
  });

  it("[N5] three Logistics steps held: each is queued, on a queue that refuses a repeated key", async () => {
    const { h, http, orderId } = await owed();
    for (const logisticsStep of ["ASSIGNED", "GOING_TO_ORIGIN", "ARRIVED_AT_ORIGIN"] as const) {
      await h.engine.runOutbound({ ...atOrigin(orderId), logisticsStep }, LAST);
    }
    const from = h.queued.length;

    await h.engine.runOutbound(confirm(orderId), FIRST);

    expect(await runReleased(h, from)).toEqual(["done", "done", "done"]);
    expect(calls(http)).toEqual(["confirm", "assignDriver", "goingToOrigin", "arrivedAtOrigin"]);
  });

  it("[N5] a host whose table cannot delete: a refused confirm leaves the step FAILED, and the marketplace's event is still followed", async () => {
    const { h, orderId } = await owed();
    Object.assign(h.memory.tables.marketplaceStatusUpdate, { deleteMany: undefined });
    await h.engine.runOutbound({ ...ready(orderId), step: "DISPATCHED" }, LAST);
    const credentials = h.memory.tables.marketplaceIntegration.rows[0]?.credentials;
    h.patchIntegration({ credentials: null });

    await h.engine.runOutbound(confirm(orderId), LAST);

    expect(rows(h)).toEqual(["DISPATCHED FAILED"]);
    h.patchIntegration({ credentials });
    expect((await deliverIfood(h, ifoodEvent("ext-1", "DSP"))).kind).toBe("moved");
  });

  it("[N5] a released Logistics step whose first run is skipped leaves no row", async () => {
    const { h, orderId } = await owed();
    await h.engine.runOutbound(atOrigin(orderId), LAST);
    const from = h.queued.length;
    await h.engine.runOutbound(confirm(orderId), FIRST);
    h.patchAcceptance(orderId, { cancellationStatus: "PENDING", cancellationRequestedAt: h.clock.at });

    expect(await runReleased(h, from)).toEqual(["skipped"]);
    expect(rows(h)).toEqual([]);
  });

  it("[N5] a released step whose first call got no answer keeps its row when a later run is skipped", async () => {
    const http = scriptedHttp((request) => {
      if (request.url.endsWith("/token")) return { status: 200, body: JSON.stringify({ accessToken: "tok", expiresIn: 3600 }) };
      return { status: request.url.endsWith("/readyToPickup") ? 503 : 202, body: "" };
    });
    const { h, orderId, job } = await released(http);
    await expect(h.engine.runOutbound(job, FIRST)).rejects.toThrow("READY");
    h.patchAcceptance(orderId, { cancellationStatus: "PENDING", cancellationRequestedAt: h.clock.at });

    expect((await h.engine.runOutbound(job, { attempt: 2, maxAttempts: 3 })).kind).toBe("skipped");

    expect(rows(h)).toEqual(["READY SENDING"]);
  });

  it("[N5] [guard] a claim that was never held keeps its row when its run is skipped", async () => {
    const { h, orderId } = await owed();
    h.memory.tables.marketplaceStatusUpdate.rows.push({ orderId, clientId: TENANT, provider: "IFOOD", step: "READY", source: "STORE", state: "SENDING", claimKey: "k1", updatedAt: h.clock.at });
    h.patchAcceptance(orderId, { confirmedAt: h.clock.at, cancellationStatus: "PENDING", cancellationRequestedAt: h.clock.at });

    expect((await h.engine.runOutbound(ready(orderId), FIRST)).kind).toBe("skipped");

    expect(rows(h)).toEqual(["READY SENDING"]);
  });

  it("[N5] the sweep took a released claim over before its job ran: the late job leaves the sweep's row alone", async () => {
    const { h, http, job } = await released();
    for (const row of h.memory.tables.marketplaceStatusUpdate.rows) row.updatedAt = h.clock.at;
    h.setNow(new Date(h.clock.at.getTime() + OUTBOUND_STALE_MS + 1_000));
    const from = h.queued.length;
    await h.engine.sweepOutbound(h.clock.at);

    expect((await h.engine.runOutbound(job, FIRST)).kind).toBe("skipped");

    expect(rows(h)).toEqual(["READY SENDING"]);
    expect(await runReleased(h, from)).toEqual(["done"]);
    expect(calls(http)).toEqual(["confirm", "readyToPickup"]);
  });

  it("[N5] the held steps cannot be read: the confirm still ends done, and the error is reported with its stack", async () => {
    const { h, orderId } = await owed();
    const lost = new Error("connection lost");
    h.memory.tables.marketplaceStatusUpdate.findMany = () => Promise.reject(lost);

    expect((await h.engine.runOutbound(confirm(orderId), FIRST)).kind).toBe("done");

    expect(h.logged.filter((line) => line.level === "error")).toEqual([{ level: "error", message: expect.stringContaining(orderId) as string }]);
    expect(h.loggedErrors).toEqual([lost]);
  });
});
