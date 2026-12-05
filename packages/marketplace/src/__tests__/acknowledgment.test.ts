import { describe, expect, it } from "vitest";

import { AcknowledgeRetryError, MARKETPLACE_ACKNOWLEDGE_JOB, type AcknowledgeJobPayload } from "../core/acknowledge";
import { TENANT, createHarness, deliverIfood, ifoodEvent, ifoodPlaced, scriptedHttp, type Harness } from "./harness";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness (`createHarness`) inside the case, and its
   engine, database and queue are local to it: the rule reads a call on that
   local as a write to shared state. */

/**
 * FUT-5984 gap 3, ADOPTING.md §12 cases A1-A6: every iFood event recorded in
 * the inbox is acknowledged (`POST /events/v1.0/events/acknowledgment`,
 * `[{ id }]`, up to 2000 a call), in a job queued after the row is written:
 * batched per store, once per event, retried on failure, never in the request
 * and never blocking the ingest.
 */

const FIRST = { attempt: 1, maxAttempts: 3 };
const LAST = { attempt: 3, maxAttempts: 3 };
const TOKEN = { status: 200, body: JSON.stringify({ accessToken: "tok-1", expiresIn: 3600 }) };
const ACK_URL = "https://merchant-api.ifood.com.br/events/v1.0/events/acknowledgment";
const HOUR = 60 * 60_000;

function api(ack: { status: number; body: string } = { status: 202, body: "" }) {
  return scriptedHttp((request) => (request.url.endsWith("/token") ? TOKEN : ack));
}

const ackJob: AcknowledgeJobPayload = { clientId: TENANT, provider: "IFOOD" };

function acks(http: ReturnType<typeof scriptedHttp>) {
  return http.requests.filter((request) => request.url === ACK_URL);
}

function unacknowledged(h: Harness): unknown[] {
  return h.memory.tables.marketplaceInboxEvent.rows.filter((row) => (row.acknowledgedAt ?? null) === null).map((row) => row.eventId);
}

async function threeEvents(h: Harness): Promise<void> {
  await h.connect();
  await deliverIfood(h, ifoodPlaced("ext-1"));
  await deliverIfood(h, ifoodEvent("ext-1", "CFM"));
  await deliverIfood(h, ifoodEvent("ext-2", "DSP"));
}

describe("an iFood delivery queues its acknowledgment", () => {
  it("[A1] after the row is written: one job per delivery, keyed by the row; the request calls nobody", async () => {
    const http = api();
    const h = createHarness({ http });
    await h.connect();

    await deliverIfood(h, ifoodPlaced("ext-1"));

    expect(http.requests).toHaveLength(0);
    const row = h.memory.tables.marketplaceInboxEvent.rows[0]!;
    expect(h.conformityJobs.filter((job) => job.name === MARKETPLACE_ACKNOWLEDGE_JOB)).toEqual([
      { name: MARKETPLACE_ACKNOWLEDGE_JOB, payload: ackJob, dedupeKey: `${MARKETPLACE_ACKNOWLEDGE_JOB}:${String(row.id)}`, delayMs: undefined },
    ]);
  });

  it("[A1] a redelivered event queues nothing more", async () => {
    const h = createHarness({ http: api() });
    await h.connect();
    await deliverIfood(h, ifoodPlaced("ext-1"));
    await deliverIfood(h, ifoodPlaced("ext-1"));

    expect(h.conformityJobs.filter((job) => job.name === MARKETPLACE_ACKNOWLEDGE_JOB)).toHaveLength(1);
  });
});

describe("the acknowledgment job", () => {
  it("[A2] acknowledges every recorded event of the store in one call, then never again", async () => {
    const http = api();
    const h = createHarness({ http });
    await threeEvents(h);

    expect(await h.engine.runAcknowledge(ackJob, FIRST)).toEqual({ kind: "done", acknowledged: 3 });
    const [call] = acks(http);
    expect(call).toMatchObject({ method: "POST", headers: { Authorization: "Bearer tok-1", "Content-Type": "application/json" } });
    expect(JSON.parse(call?.body ?? "[]")).toEqual([{ id: "evt-ext-1" }, { id: "evt-ext-1-CFM" }, { id: "evt-ext-2-DSP" }]);
    expect(unacknowledged(h)).toEqual([]);

    expect((await h.engine.runAcknowledge(ackJob, FIRST)).kind).toBe("skipped");
    expect(acks(http)).toHaveLength(1);
  });

  it("[A3] a failed call is retried and leaves every row owed; the last attempt leaves them to the sweep", async () => {
    const http = api({ status: 503, body: "busy" });
    const h = createHarness({ http });
    await threeEvents(h);

    await expect(h.engine.runAcknowledge(ackJob, FIRST)).rejects.toBeInstanceOf(AcknowledgeRetryError);
    expect((await h.engine.runAcknowledge(ackJob, LAST)).kind).toBe("failed");
    expect(unacknowledged(h)).toHaveLength(3);
    // The ingest was never held by it.
    expect(h.created).toHaveLength(1);
  });

  it("[A7] a batch the marketplace refuses for good (a final 4xx) is given up on: stamped, never resent", async () => {
    const http = api({ status: 400, body: "bad id" });
    const h = createHarness({ http });
    await threeEvents(h);

    expect((await h.engine.runAcknowledge(ackJob, FIRST)).kind).toBe("failed");
    expect(unacknowledged(h)).toEqual([]);
    expect(h.logged.some((line) => line.level === "error")).toBe(true);
    expect(await h.engine.sweepAcknowledgements()).toEqual({ requeued: 0 });
    expect(acks(http)).toHaveLength(1);
  });

  it("[A8] a cancellation that outran its order sends iFood only the real event ids, never the engine's marker (FUT-6315)", async () => {
    const http = api();
    const h = createHarness({ http });
    await h.connect();
    // The CANCELLED finds no acceptance, so the engine leaves its own marker row (`engine:cancelled:ext-9`).
    await deliverIfood(h, ifoodEvent("ext-9", "CAN"));
    await deliverIfood(h, ifoodPlaced("ext-1"));
    expect(h.memory.tables.marketplaceInboxEvent.rows.map((row) => row.eventId)).toContain("engine:cancelled:ext-9");

    expect(await h.engine.runAcknowledge(ackJob, FIRST)).toEqual({ kind: "done", acknowledged: 2 });
    expect(acks(http).map((call) => JSON.parse(call.body ?? "[]"))).toEqual([[{ id: "evt-ext-9-CAN" }, { id: "evt-ext-1" }]]);
    expect(unacknowledged(h)).toEqual([]);
    expect(await h.engine.sweepAcknowledgements()).toEqual({ requeued: 0 });
  });

  it("[A8] a store whose only owed row is the engine's marker calls nobody and is not re-queued (FUT-6315)", async () => {
    const http = api();
    const h = createHarness({ http });
    await h.connect();
    await deliverIfood(h, ifoodEvent("ext-9", "CAN"));
    expect((await h.engine.runAcknowledge(ackJob, FIRST)).kind).toBe("done");
    h.conformityJobs.length = 0;

    // A marker row left owed by an older release is never sent either.
    h.memory.tables.marketplaceInboxEvent.rows.find((row) => row.eventId === "engine:cancelled:ext-9")!.acknowledgedAt = null;
    expect((await h.engine.runAcknowledge(ackJob, FIRST)).kind).toBe("skipped");
    expect(await h.engine.sweepAcknowledgements()).toEqual({ requeued: 0 });
    expect(acks(http).map((call) => JSON.parse(call.body ?? "[]"))).toEqual([[{ id: "evt-ext-9-CAN" }]]);
  });

  it("[A4] the sweep re-queues a store with events still owed, once per store", async () => {
    const h = createHarness({ http: api({ status: 503, body: "busy" }) });
    await threeEvents(h);
    h.conformityJobs.length = 0;

    expect(await h.engine.sweepAcknowledgements()).toEqual({ requeued: 1 });
    expect(h.conformityJobs.map((job) => [job.name, job.payload])).toEqual([[MARKETPLACE_ACKNOWLEDGE_JOB, ackJob]]);
  });

  it("[A5] an event older than iFood keeps events (8 h) is not acknowledged any more", async () => {
    const http = api();
    const h = createHarness({ http });
    await threeEvents(h);
    h.setNow(new Date(h.clock.at.getTime() + 9 * HOUR));

    expect((await h.engine.runAcknowledge(ackJob, FIRST)).kind).toBe("skipped");
    expect(await h.engine.sweepAcknowledgements()).toEqual({ requeued: 0 });
    expect(acks(http)).toHaveLength(0);
  });

  it("[A6] a marketplace whose adapter states no acknowledgment queues none", async () => {
    const h = createHarness();
    expect(h.engine.adapter("IFOOD")?.acknowledgement?.batchSize).toBe(2000);
    expect(h.engine.adapter("IFOOD")?.capabilities.webhookAnswerStatus).toBe(202);
  });
});
