import { describe, expect, it } from "vitest";

import type { OutboundJobPayload } from "../core/outbound-queue";
import { TENANT, createHarness, deliverIfood, ifoodPlaced, scriptedHttp, type Harness } from "./harness";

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
async function owed(options: { driver?: () => boolean; holds?: () => boolean } = {}) {
  const http = iFood();
  const h = createHarness({
    http,
    selectedColumnsOnly: true,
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

    await h.engine.runOutbound({ clientId: TENANT, orderId, action: "confirm" }, FIRST);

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

    expect((await h.engine.runOutbound({ clientId: TENANT, orderId, action: "confirm" }, LAST)).kind).toBe("failed");

    expect(rows(h)).toEqual([]);
    expect(await runReleased(h, from)).toEqual([]);
    expect(calls(http)).toEqual([]);
  });

  it("[N5] iFood says it has the order (CFM): the held step is told", async () => {
    const { h, http, orderId } = await owed();
    await h.engine.runOutbound(ready(orderId), LAST);
    const from = h.queued.length;

    await deliverIfood(h, { id: "evt-cfm", code: "CFM", fullCode: "CONFIRMED", orderId: "ext-1", merchantId: "merchant-IFOOD", createdAt: h.clock.at.toISOString() });

    expect(await runReleased(h, from)).toEqual(["done"]);
    expect(calls(http)).toEqual(["readyToPickup"]);
  });

  it("[N5] a step the order no longer holds when the confirm goes through is not told, and can be told later", async () => {
    let holds = true;
    const { h, http, orderId } = await owed({ holds: () => holds });
    await h.engine.runOutbound(ready(orderId), LAST);
    const from = h.queued.length;
    holds = false;
    await h.engine.runOutbound({ clientId: TENANT, orderId, action: "confirm" }, FIRST);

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
