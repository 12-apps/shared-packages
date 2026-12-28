import { describe, expect, it } from "vitest";

import type { MarketplaceAdapter } from "../core/adapter";
import type { MarketplaceOpeningHoursAdapter } from "../core/opening-hours-port";
import { MARKETPLACE_OPENING_HOURS_JOB } from "../core/opening-hours";
import { MARKETPLACE_AVAILABILITY_JOB } from "../core/pause-store";
import type { NormalizedMarketplaceOrder } from "../core/types";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { DISPUTE_ID, ifoodDispute } from "./dispute-fixtures";
import { TENANT, createHarness, deliverIfood, ifoodEvent, ifoodPlaced, type Harness } from "./harness";
import { throughQueue, type Attempt } from "./waiting-queue";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case mounts its OWN harness and marketplace (`mounted`) inside the
   case; the rule reads a call on that local as a write to shared state. */

/**
 * FUT-7876, the engine's half: a marketplace that answers "wait"
 * (`{ kind: "retry", reason, retryAfterMs }`) has that time reach the queue on
 * the error the job throws, at EVERY place a job throws one, unless the wait
 * would end past the age at which the row's own sweep queues it again.
 *
 * What the queue does with it is `@12-apps/jobs`' half; `throughQueue` below
 * stands in for it. [guard] marks a case that already held before FUT-7876.
 */

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const LAST = { attempt: 3, maxAttempts: 3 };
const PROVIDER = "IFOOD";
const limitedAnswer = (retryAfterMs?: unknown): { kind: "retry"; reason: string } => {
  const said = { kind: "retry" as const, reason: "asked again too soon", ...(retryAfterMs === undefined ? {} : { retryAfterMs }) };
  return said;
};

/**
 * A marketplace whose rate limit ends at a moment: until then every call is a
 * retry naming the time left (or `says`, or nothing with `silent`); after it,
 * every call succeeds.
 */
function limitedMarketplace() {
  const limit = { until: Number.POSITIVE_INFINITY, says: undefined as unknown, silent: false, calls: 0 };
  const call = <T,>(now: Date, success: T): T | { kind: "retry"; reason: string } => {
    limit.calls += 1;
    const left = limit.until - now.getTime();
    if (left <= 0) return success;
    return limitedAnswer(limit.silent ? undefined : (limit.says ?? left));
  };
  const accepted = { kind: "accepted" as const };
  const ifood = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
  const order = ifood.normalize(ifoodPlaced("ext-1"))?.order as NormalizedMarketplaceOrder;
  const adapter: MarketplaceAdapter & MarketplaceOpeningHoursAdapter = {
    ...ifood,
    confirm: async (ctx) => call(ctx.now, accepted),
    requestCancellation: async (ctx) => call(ctx.now, accepted),
    informStatus: async (ctx) => call(ctx.now, accepted),
    logistics: {
      ...ifood.logistics!,
      assignDriver: async (ctx) => call(ctx.now, accepted),
      step: async (ctx) => call(ctx.now, accepted),
    },
    fetchOrder: async (ctx) => call(ctx.now, { kind: "order" as const, order }),
    acknowledgement: { batchSize: 100, retentionMs: 8 * 60 * MINUTE, send: async (ctx) => call(ctx.now, accepted) },
    courier: {
      validatePickupCode: async (ctx) => call(ctx.now, { kind: "answered" as const, valid: true }),
      tracking: async () => limitedAnswer(),
    },
    catalogue: {
      mode: "push",
      publishItem: async (ctx) => call(ctx.now, { kind: "published" as const, externalId: "px-1" }),
      withdrawItem: async (ctx) => call(ctx.now, accepted),
    },
    disputes: { answer: async (ctx) => call(ctx.now, accepted) },
    availability: {
      kind: "interruption",
      pause: async (ctx, request) => call(ctx.now, { kind: "paused" as const, externalId: request.key, until: request.until }),
      resume: async (ctx) => call(ctx.now, accepted),
    },
    openingHours: {
      read: async () => ({ kind: "ok", value: [] }),
      replace: async (ctx) => call(ctx.now, { kind: "ok" as const, value: undefined }),
    },
  };
  return { adapter, limit };
}

type Marketplace = ReturnType<typeof limitedMarketplace>;
type Run = (attempt: Attempt) => Promise<{ kind: string }>;

interface Site {
  /** The job and, for the outbound job, its action. */
  name: string;
  /** The job's own backoff: exponential from here (`server/jobs.ts`). */
  backoffMs: number;
  /** The age, from the moment the work was asked for, at which a sweep queues the row again. */
  sweepAgeMs?: number;
  /** One pass of that sweep. Returns how many jobs it queued. */
  sweep?: (h: Harness) => Promise<number>;
  /** How the job says it did its work. */
  success: string;
  /** Ask for the work, with the marketplace still open, and return the job's body. */
  ask: (h: Harness) => Promise<Run>;
  /** The row as it stands, for a comparison. */
  row: (h: Harness) => unknown;
}

const latestPayload = (h: Harness, name: string): never => {
  const job = h.enqueued.filter((entry) => entry.name === name).at(-1);
  if (!job) throw new Error(`no ${name} job queued`);
  return job.payload as never;
};

async function acceptedOrder(h: Harness, patch: Record<string, unknown> = {}): Promise<string> {
  const outcome = await deliverIfood(h, ifoodPlaced("ext-1"));
  if (outcome.kind !== "ingested") throw new Error(outcome.kind);
  await h.engine.decide({ clientId: TENANT, orderId: outcome.orderId, decision: "ACCEPT" });
  h.patchAcceptance(outcome.orderId, patch);
  return outcome.orderId;
}

const acceptanceRow = (h: Harness) => h.memory.tables.marketplaceAcceptance.rows;
const statusRows = (h: Harness) => h.memory.tables.marketplaceStatusUpdate.rows;
const inboxRows = (h: Harness) => h.memory.tables.marketplaceInboxEvent.rows;

/** One reconcile pass over the owed fetches, as `reconcile-inbox` runs it. */
async function reconcile(h: Harness): Promise<number> {
  const before = h.enqueued.length;
  for (const event of await h.engine.retryable()) await h.engine.reprocess(event);
  return h.enqueued.length - before;
}
async function outboundPass(h: Harness): Promise<number> {
  const swept = await h.engine.sweepOutbound();
  return swept.requeued + swept.catalogueRequeued;
}

const SITES: readonly Site[] = [
  {
    name: "fetch-order",
    backoffMs: 5 * SECOND,
    sweepAgeMs: 2 * MINUTE,
    sweep: reconcile,
    success: "ingested",
    ask: async (h) => {
      await deliverIfood(h, ifoodEvent("ext-1", "PLC"));
      const payload = latestPayload(h, "marketplace.fetch-order");
      return (attempt) => h.engine.runFetchOrder(payload, attempt);
    },
    row: inboxRows,
  },
  {
    name: "outbound confirm",
    backoffMs: 30 * SECOND,
    sweepAgeMs: 10 * MINUTE,
    sweep: outboundPass,
    success: "done",
    ask: async (h) => {
      const orderId = await acceptedOrder(h);
      return (attempt) => h.engine.runOutbound({ clientId: TENANT, orderId, action: "confirm" }, attempt);
    },
    row: acceptanceRow,
  },
  {
    name: "outbound requestCancellation",
    backoffMs: 30 * SECOND,
    sweepAgeMs: 10 * MINUTE,
    sweep: outboundPass,
    success: "done",
    ask: async (h) => {
      const outcome = await deliverIfood(h, ifoodPlaced("ext-1"));
      if (outcome.kind !== "ingested") throw new Error(outcome.kind);
      const { orderId } = outcome;
      const reasonCode = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US }).cancellationReasons().find((reason) => !reason.needsItems)!.code;
      await h.engine.decide({ clientId: TENANT, orderId, decision: "REJECT", reasonCode });
      return (attempt) => h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, attempt);
    },
    row: acceptanceRow,
  },
  {
    name: "outbound status",
    backoffMs: 30 * SECOND,
    sweepAgeMs: 10 * MINUTE,
    sweep: outboundPass,
    success: "done",
    ask: async (h) => {
      const orderId = await acceptedOrder(h, { deliveredBy: "MARKETPLACE", confirmedAt: h.clock.at });
      return (attempt) => h.engine.runOutbound({ clientId: TENANT, orderId, action: "status", step: "READY", claimKey: "k1" }, attempt);
    },
    row: statusRows,
  },
  {
    name: "outbound logistics",
    backoffMs: 30 * SECOND,
    sweepAgeMs: 10 * MINUTE,
    sweep: outboundPass,
    success: "done",
    ask: async (h) => {
      const orderId = await acceptedOrder(h, { deliveredBy: "MERCHANT", confirmedAt: h.clock.at });
      return (attempt) =>
        h.engine.runOutbound({ clientId: TENANT, orderId, action: "logistics", logisticsStep: "ASSIGNED", claimKey: "k1" }, attempt);
    },
    row: statusRows,
  },
  {
    name: "outbound validatePickupCode",
    backoffMs: 30 * SECOND,
    success: "done",
    ask: async (h) => {
      const orderId = await acceptedOrder(h, { deliveredBy: "MARKETPLACE", confirmedAt: h.clock.at });
      return (attempt) => h.engine.runOutbound({ clientId: TENANT, orderId, action: "validatePickupCode", code: "4821" }, attempt);
    },
    row: (h) => h.pickupCodeVerdicts,
  },
  {
    name: "acknowledge",
    backoffMs: 10 * SECOND,
    success: "done",
    ask: async (h) => {
      await deliverIfood(h, ifoodPlaced("ext-1"));
      return (attempt) => h.engine.runAcknowledge({ clientId: TENANT, provider: PROVIDER }, attempt);
    },
    row: inboxRows,
  },
  {
    name: "catalogue",
    backoffMs: 10 * SECOND,
    sweepAgeMs: 10 * MINUTE,
    sweep: outboundPass,
    success: "done",
    ask: async (h) => {
      await h.engine.publish({ clientId: TENANT, provider: PROVIDER, productId: "p-1" });
      const payload = latestPayload(h, "marketplace.catalogue");
      return (attempt) => h.engine.runCatalogue(payload, attempt);
    },
    row: (h) => h.engine.catalogueState({ clientId: TENANT, productIds: ["p-1"], providers: [PROVIDER] }),
  },
  {
    name: "dispute-answer",
    backoffMs: 10 * SECOND,
    sweepAgeMs: 10 * MINUTE,
    sweep: outboundPass,
    success: "answered",
    ask: async (h) => {
      const orderId = await acceptedOrder(h, { confirmedAt: h.clock.at });
      if (!orderId) throw new Error("no order");
      await deliverIfood(h, ifoodDispute("ext-1"));
      await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "ACCEPT" } });
      return (attempt) => h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: DISPUTE_ID }, attempt);
    },
    row: (h) => h.memory.tables.marketplaceDispute.rows,
  },
  {
    name: "availability",
    backoffMs: 10 * SECOND,
    sweepAgeMs: 10 * MINUTE,
    sweep: async (h) => (await h.engine.sweepAvailability()).requeued,
    success: "done",
    ask: async (h) => {
      const now = h.clock.at;
      await h.engine.pauseStore({ clientId: TENANT, until: new Date(now.getTime() + 60 * MINUTE), reason: "Kitchen", timeZone: "UTC", now });
      const payload = latestPayload(h, MARKETPLACE_AVAILABILITY_JOB);
      return (attempt) => h.engine.runAvailability(payload, attempt);
    },
    row: (h) => h.engine.availabilityState(TENANT),
  },
  {
    name: "opening-hours",
    backoffMs: 10 * SECOND,
    success: "done",
    ask: async (h) => {
      await h.engine.sendOpeningHours({ clientId: TENANT });
      const payload = latestPayload(h, MARKETPLACE_OPENING_HOURS_JOB);
      return (attempt) => h.engine.runOpeningHours(payload, attempt);
    },
    row: (h) => h.engine.openingHoursState(TENANT),
  },
];

/** The status table's `updatedAt`, which Prisma stamps on every write and the in-memory table leaves at its default. */
function stampStatusWrites(h: Harness): void {
  const table = h.memory.tables.marketplaceStatusUpdate;
  const create = table.create.bind(table);
  const updateMany = table.updateMany.bind(table);
  table.create = ((args: { data: object }) => create({ ...args, data: { ...args.data, updatedAt: h.clock.at } } as never)) as typeof table.create;
  table.updateMany = ((args: { data: object }) =>
    updateMany({ ...args, data: { ...args.data, updatedAt: h.clock.at } } as never)) as typeof table.updateMany;
}

/** A connected store on a limited marketplace, one piece of work asked for, and its job. */
async function mounted(site: Pick<Site, "ask">, options: Parameters<typeof createHarness>[0] = {}, adapterPatch: Partial<MarketplaceAdapter> = {}) {
  const marketplace: Marketplace = limitedMarketplace();
  const h = createHarness({
    adapters: [{ ...marketplace.adapter, ...adapterPatch }],
    catalogue: {
      items: async (_clientId, ids) =>
        new Map(ids.map((id) => [id, { name: "Burger", description: "Bun", imageUrl: "https://img.test/b.png", categoryName: "Burgers", priceCents: 2500 }])),
      image: async () => null,
    },
    openingHours: { week: async () => [[{ open: "10:00", close: "19:00" }], [], [], [], [], [], []] },
    logisticsCredentials: () => ({ clientId: "l", clientSecret: "l-secret", webhookSecret: null }),
    logisticsDriver: () => ({ name: "Ze", phone: "11988887777", vehicle: "MOTORCYCLE" }),
    statusHolds: () => true,
    pickupCodeHook: true,
    ...options,
  });
  stampStatusWrites(h);
  await h.connect(PROVIDER);
  const run = await site.ask(h);
  h.logged.length = 0;
  marketplace.limit.calls = 0;
  const start = h.clock.at.getTime();
  /** Move the clock to this long after the work was asked for. */
  const at = (ms: number) => h.setNow(new Date(start + ms));
  return { h, run, at, limit: marketplace.limit, start };
}

/** What a run threw, for its `retryAfterMs`; a run that ended is a failed case. */
async function thrownBy(run: Promise<{ kind: string }>): Promise<Error & { retryAfterMs?: unknown }> {
  try {
    const outcome = await run;
    throw new Error(`the run ended (${outcome.kind}) instead of asking for a retry`);
  } catch (error) {
    return error as Error & { retryAfterMs?: unknown };
  }
}

const swept = SITES.filter((site) => site.sweep !== undefined);

describe.each(SITES)("$name, told to wait", (site) => {
  it("throws the wait on the error, beside today's message", async () => {
    const { run, limit } = await mounted(site);
    limit.says = 45 * SECOND;
    const error = await thrownBy(run({ attempt: 1, maxAttempts: 3 }));
    expect(error.message).toContain("asked again too soon");
    expect(error.name).toMatch(/RetryError$/);
    expect(error.retryAfterMs).toBe(45 * SECOND);
  });

  it("[guard] throws no wait when the marketplace named none", async () => {
    const { run, limit } = await mounted(site);
    limit.silent = true;
    const error = await thrownBy(run({ attempt: 1, maxAttempts: 3 }));
    expect(error.name).toMatch(/RetryError$/);
    expect(error.retryAfterMs).toBeUndefined();
  });

  it("[guard] on the last attempt ends exactly as an answer with no wait does", async () => {
    const named = await mounted(site);
    named.limit.says = 45 * SECOND;
    const unnamed = await mounted(site);
    unnamed.limit.silent = true;
    const outcome = await named.run(LAST);
    expect(outcome).toEqual(await unnamed.run(LAST));
    expect(outcome.kind).not.toBe(site.success);
    const shape = async (h: Harness) => JSON.stringify(await site.row(h)).replace(/"(id|attemptKey|attemptUntil)":"[^"]*"/g, "");
    expect(await shape(named.h)).toBe(await shape(unnamed.h));
    expect(named.h.logged).toEqual(unnamed.h.logged);
  });

  it("does the work once the limit ends, where the job's own backoffs would have run out", async () => {
    const { h, run, at, limit, start } = await mounted(site);
    // Past the job's own two backoffs, and short enough to fit the sweep's age.
    limit.until = start + site.backoffMs * 3 + 10 * SECOND;
    const { outcome } = await throughQueue({ backoffMs: site.backoffMs, run, at });
    expect(outcome.kind).toBe(site.success);
    expect(h.logged.filter((line) => line.level === "error")).toEqual([]);
  });

  it("[guard] waiting leaves no error behind", async () => {
    const { h, run, limit } = await mounted(site);
    limit.says = 45 * SECOND;
    await thrownBy(run({ attempt: 1, maxAttempts: 3 }));
    expect(h.logged.filter((line) => line.level === "error")).toEqual([]);
  });
});

describe.each(swept)("$name and its sweep", (site) => {
  it("a pass every four seconds of the wait queues nothing, and the job then does the work", async () => {
    const { h, run, at, limit, start } = await mounted(site);
    limit.until = start + site.backoffMs * 3 + 10 * SECOND;
    const passes: number[] = [];
    const attempts = () => inboxRows(h).map((row) => row.attempts);
    const before = attempts();
    const counted: unknown[] = [];
    const { outcome } = await throughQueue({ backoffMs: site.backoffMs, run, at }, async () => {
      passes.push(await site.sweep!(h));
      counted.push(attempts());
    });
    expect(passes.length).toBeGreaterThan(0);
    expect(passes.every((queued) => queued === 0)).toBe(true);
    expect(counted.every((seen) => JSON.stringify(seen) === JSON.stringify(before))).toBe(true);
    expect(outcome.kind).toBe(site.success);
  });

  it("[guard] carries no wait that would end past the sweep's age", async () => {
    const { run, at, limit } = await mounted(site);
    limit.says = 100 * SECOND;
    // `updatedAt` is the date a status row is swept by: its claim is made by the first attempt.
    await thrownBy(run({ attempt: 1, maxAttempts: 3 }));
    at(site.sweepAgeMs! - 90 * SECOND);
    const error = await thrownBy(run({ attempt: 2, maxAttempts: 3 }));
    expect(error.retryAfterMs).toBeUndefined();
  });

  it("carries a wait that ends just inside the sweep's age", async () => {
    const { run, at, limit } = await mounted(site);
    limit.says = 80 * SECOND;
    await thrownBy(run({ attempt: 1, maxAttempts: 3 }));
    at(site.sweepAgeMs! - 90 * SECOND);
    expect((await thrownBy(run({ attempt: 2, maxAttempts: 3 }))).retryAfterMs).toBe(80 * SECOND);
  });

  it("[guard] a job lost during its wait is queued again by the first pass past the age", async () => {
    const { h, run, at, limit } = await mounted(site);
    limit.says = 45 * SECOND;
    await thrownBy(run({ attempt: 1, maxAttempts: 3 }));
    at(site.sweepAgeMs! + MINUTE);
    expect(await site.sweep!(h)).toBe(1);
  });

  it("[guard] a row settled during the wait is not sent again by the next attempt", async () => {
    const { run, limit } = await mounted(site);
    limit.says = 45 * SECOND;
    await thrownBy(run({ attempt: 1, maxAttempts: 3 }));
    limit.until = 0;
    expect((await run({ attempt: 1, maxAttempts: 3 })).kind).toBe(site.success);
    const calls = limit.calls;
    // "done", with nothing sent, where the job compares and finds nothing left to do; "skipped" elsewhere.
    expect(["done", "skipped"]).toContain((await run({ attempt: 2, maxAttempts: 3 })).kind);
    expect(limit.calls).toBe(calls);
  });
});

const site = (name: string): Site => SITES.find((candidate) => candidate.name === name)!;

describe("the waits that must leave room for what comes after them", () => {
  it("[guard] fetch-order: a wait that fits alone, but not with the backoff after it, is not carried", async () => {
    const { run, limit } = await mounted(site("fetch-order"));
    // 115 s, then the second backoff's 10 s: the last attempt would start at 125 s, and the row is swept at 120 s.
    limit.says = 115 * SECOND;
    expect((await thrownBy(run({ attempt: 1, maxAttempts: 3 }))).retryAfterMs).toBeUndefined();
  });

  it("[guard] a cancellation never waits past the marketplace's answer window", async () => {
    const { run, limit } = await mounted(site("outbound requestCancellation"), { cancellationWindowMs: MINUTE, cancellationHooks: true });
    limit.says = 100 * SECOND;
    expect((await thrownBy(run({ attempt: 1, maxAttempts: 3 }))).retryAfterMs).toBeUndefined();
  });

  it("[guard] an outbound job queued again by its sweep runs on its own backoff", async () => {
    const { run, at, limit } = await mounted(site("outbound confirm"));
    limit.says = 100 * SECOND;
    at(11 * MINUTE);
    expect((await thrownBy(run({ attempt: 1, maxAttempts: 3 }))).retryAfterMs).toBeUndefined();
  });
});

describe("the two jobs whose rows differ", () => {
  it("[guard] acknowledge: a pass during the wait queues a second job, and the events are acknowledged once", async () => {
    const { h, run, at, limit } = await mounted(site("acknowledge"));
    limit.says = 45 * SECOND;
    await thrownBy(run({ attempt: 1, maxAttempts: 3 }));
    at(30 * SECOND);
    expect(await h.engine.sweepAcknowledgements()).toEqual({ requeued: 1 });
    limit.until = 0;
    expect((await run({ attempt: 1, maxAttempts: 3 })).kind).toBe("done");
    const calls = limit.calls;
    expect((await run({ attempt: 2, maxAttempts: 3 })).kind).toBe("skipped");
    expect(limit.calls).toBe(calls);
  });

  const REASONS: Pick<Site, "ask"> = {
    ask: async (h) => {
      const orderId = await acceptedOrder(h);
      return (attempt) => h.engine.runCancellationReasons({ clientId: TENANT, orderId }, attempt);
    },
  };

  it("cancellation-reasons: throws the wait on the error", async () => {
    const { run } = await mounted(REASONS, {}, { orderCancellationReasons: async () => limitedAnswer(45 * SECOND) });
    expect((await thrownBy(run({ attempt: 1, maxAttempts: 3 }))).retryAfterMs).toBe(45 * SECOND);
  });

  it("[guard] cancellation-reasons: the last attempt keeps the static list, with no error", async () => {
    const { h, run } = await mounted(REASONS, {}, { orderCancellationReasons: async () => limitedAnswer(45 * SECOND) });
    expect(await run(LAST)).toEqual({ kind: "failed", reason: "asked again too soon" });
    expect(h.logged.map((line) => line.level)).toEqual(["warn"]);
  });
});
