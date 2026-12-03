import { describe, expect, it } from "vitest";

import { CONFIRMED_BEFORE_ORDER } from "../core/marketplace-confirmed";
import { MARKETPLACE_CANCELLATION_REASONS_JOB, type CancellationReasonsJobPayload } from "../core/order-reasons";
import { TENANT, createHarness, deliverIfood, ifoodEvent, ifoodPlaced, scriptedHttp, type Harness } from "./harness";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness (`createHarness`) inside the case, and its
   engine, database and queue are local to it: the rule reads a call on that
   local as a write to shared state. */

/**
 * FUT-5984, ADOPTING.md §12 case C5: a confirmation (iFood CFM) that arrived
 * before its order is applied by the `marketplace.cancellation-reasons` job the
 * ingest already queues, never inline in the ingest. The ingest of an order the
 * store does not auto-accept reads `marketplace_inbox_events` no more.
 */

const FIRST = { attempt: 1, maxAttempts: 3 };
const TOKEN = { status: 200, body: JSON.stringify({ accessToken: "tok-1", expiresIn: 3600 }) };

/** iFood answering the token and the order's reasons, so the job's own read lands. */
function api() {
  return scriptedHttp((request) => {
    if (request.url.endsWith("/token")) return TOKEN;
    if (request.url.endsWith("/cancellationReasons")) return { status: 200, body: JSON.stringify({ reasons: [{ code: "501", description: "X" }] }) };
    return { status: 202, body: "" };
  });
}

/** Record every inbox read that looks for a confirmation deferred before its order. */
function spyDeferredReads(h: Harness): unknown[] {
  const table = h.memory.tables.marketplaceInboxEvent;
  const reads: unknown[] = [];
  const findMany = table.findMany.bind(table);
  table.findMany = async (args: unknown) => {
    if ((args as { where?: { error?: unknown } } | undefined)?.where?.error === CONFIRMED_BEFORE_ORDER) reads.push(args);
    return findMany(args);
  };
  return reads;
}

function reasonsJobs(h: Harness): CancellationReasonsJobPayload[] {
  return h.conformityJobs
    .filter((job) => job.name === MARKETPLACE_CANCELLATION_REASONS_JOB)
    .map((job) => job.payload as CancellationReasonsJobPayload);
}

function inboxRow(h: Harness, eventId: string): Record<string, unknown> | undefined {
  return h.memory.tables.marketplaceInboxEvent.rows.find((row) => row.eventId === eventId);
}

async function ingest(h: Harness): Promise<string> {
  const placed = await deliverIfood(h, ifoodPlaced("ext-1"));
  if (placed.kind !== "ingested") throw new Error(placed.kind);
  return placed.orderId;
}

describe("the ingest defers the early-confirmation read to the job", () => {
  it("[C5a] an order the store does not auto-accept ingests with no deferred-confirmation read; its job is told to apply them", async () => {
    const h = createHarness({ http: api() });
    await h.connect();
    const reads = spyDeferredReads(h);

    const orderId = await ingest(h);

    expect(reads).toEqual([]);
    expect(reasonsJobs(h)).toEqual([{ clientId: TENANT, orderId, deferredConfirmations: true }]);
  });

  it("[C5b] an auto-accepted order's job carries no such ask and reads no deferred confirmation", async () => {
    const h = createHarness({ http: api() });
    await h.connect("IFOOD", { autoAccept: true });
    const reads = spyDeferredReads(h);

    const orderId = await ingest(h);
    expect(reasonsJobs(h)).toEqual([{ clientId: TENANT, orderId }]);

    await h.engine.runCancellationReasons({ clientId: TENANT, orderId }, FIRST);
    expect(reads).toEqual([]);
  });
});

describe("the cancellation-reasons job applies a pending confirmation", () => {
  it("[C5c] a CFM deferred before its order is applied by the job: the order is ACCEPTED, no confirm sent", async () => {
    const h = createHarness({ http: api() });
    await h.connect();
    await deliverIfood(h, ifoodEvent("ext-1", "CFM"));
    const orderId = await ingest(h);
    expect(h.acceptance(orderId)).toMatchObject({ status: "AWAITING" });

    await h.engine.runCancellationReasons({ clientId: TENANT, orderId, deferredConfirmations: true }, FIRST);

    expect(h.acceptance(orderId)).toMatchObject({ status: "ACCEPTED", confirmedAt: h.clock.at });
    expect(h.accepted).toEqual([orderId]);
    expect(h.enqueued.filter((job) => job.payload.action === "confirm")).toEqual([]);
    expect(inboxRow(h, "evt-ext-1-CFM")).toMatchObject({ status: "PROCESSED" });
  });

  it("[C5d] with nothing deferred, the job leaves the order AWAITING for a person", async () => {
    const h = createHarness({ http: api() });
    await h.connect();
    const orderId = await ingest(h);

    await h.engine.runCancellationReasons({ clientId: TENANT, orderId, deferredConfirmations: true }, FIRST);

    expect(h.acceptance(orderId)).toMatchObject({ status: "AWAITING", confirmedAt: null });
    expect(h.accepted).toEqual([]);
  });
});
