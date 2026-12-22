import { describe, expect, it } from "vitest";

import { createMarketplaceEngine } from "../../core/engine";
import type { MarketplaceOrderPort } from "../../core/ports";
import type { NormalizedMarketplaceOrder } from "../../core/types";
import { NOW, TENANT, type Harness } from "../../__tests__/harness";
import { createMemoryDb } from "../../__tests__/memory-db";
import { selectedColumnsOnly } from "../../__tests__/selected-columns";
import { DETAIL_PATH, MINUTE, delivered, detailOf, drain, foodAdapter, later, requestsPlatform, sweeps, timedOut, withOrder, type Platform } from "./cancel-requests";
import { answer } from "./open-platform";
import { arrive, connect } from "./order-calls";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN engine inside the case; the rule reads a call on
   that local as a write to shared state. */

/**
 * FUT-7710, the contract: `orderPartialCancel` (page 1981) names the order and
 * nothing else. The order is read again (page 1983) and the host is handed it
 * whole, as it is now, through a hook a host may bind: `onOrderChanged`. No
 * order is ingested twice and none is cancelled by it.
 *
 * NOT recorded: no real partial cancellation has been seen. The event and the
 * detail are the docs' examples; `submit_refund_amount` (how many of an item
 * were refunded) and `price.refund_price` follow the detail page's own rule,
 * "Amount - submit_refund_amount = Actual number of items currently in order".
 */

const burger = (patch: Record<string, unknown> = {}) => ({
  app_item_id: "menu-1",
  name: "Burger",
  total_price: 3000,
  sku_price: 1000,
  amount: 3,
  remark: "",
  sub_item_list: [],
  ...patch,
});
const juice = (patch: Record<string, unknown> = {}) => ({ ...burger(), app_item_id: "menu-2", name: "Juice", total_price: 500, sku_price: 500, amount: 1, ...patch });
const price = { order_price: 3500, real_price: 3500, real_pay_price: 3500, delivery_price: 0, refund_price: 1500 };

/** The order after 99Food refunded one burger and the juice. */
const AFTER = { order_items: [burger({ submit_refund_amount: 1 }), juice({ submit_refund_amount: 1 })], price };
/** The same, with nothing left. */
const NOTHING_LEFT = { order_items: [burger({ submit_refund_amount: 3 }), juice({ submit_refund_amount: 1 })], price: { ...price, refund_price: 3500 } };

interface Told {
  clientId: string;
  orderId: string;
  order: NormalizedMarketplaceOrder;
}

/** An engine whose host binds `onOrderChanged`; it fails the first `failures` times. The rest of a harness these rows use. */
async function changing(http: Platform, failures = 0) {
  const memory = createMemoryDb();
  const store = selectedColumnsOnly(memory);
  const clock = { at: NOW };
  const told: Told[] = [];
  const created: NormalizedMarketplaceOrder[] = [];
  const refused: string[] = [];
  const queued: { name: string; payload: unknown }[] = [];
  const quiet = () => undefined;
  const order = {
    admit: async () => ({ admitted: true }),
    create: async (_clientId: string, placed: NormalizedMarketplaceOrder) => {
      created.push(placed);
      return `order-${created.length}`;
    },
    catalogHas: async () => true,
    onAccepted: async () => undefined,
    onRefused: async (_clientId: string, orderId: string) => {
      refused.push(orderId);
    },
    summarize: async () => new Map(),
    onOrderChanged: async (clientId: string, orderId: string, changed: NormalizedMarketplaceOrder) => {
      told.push({ clientId, orderId, order: changed });
      if (told.length <= failures) throw new Error("the host is down");
    },
  } as MarketplaceOrderPort;
  const engine = createMarketplaceEngine({
    db: async () => store.db,
    transaction: store.transaction,
    order,
    secrets: { seal: (plain) => `sealed:${plain}`, open: (sealed) => sealed.slice("sealed:".length) },
    http: http.http,
    enqueue: {
      enqueue: async (name, payload) => {
        queued.push({ name, payload });
        return { enqueued: true };
      },
    },
    audit: { record: async () => undefined },
    clock: { now: () => clock.at },
    logger: { info: quiet, warn: quiet, error: quiet },
    publishChanged: quiet,
    defaultAckSlaSeconds: 300,
    reconcileBatchSize: 50,
    maxInboxAttempts: 5,
    adapters: [foodAdapter()],
  });
  const setNow = (at: Date) => {
    clock.at = at;
  };
  const h = { engine, memory, queued, clock, setNow } as unknown as Harness;
  await connect(h);
  return { h, http, told, created, refused };
}

/** The same with the docs' order in it. */
async function placed(http: Platform, failures = 0) {
  const seat = await changing(http, failures);
  const orderId = await arrive(seat.h);
  return { ...seat, orderId };
}

/** The event, and everything it queued. */
async function partial(h: Harness) {
  const since = h.queued.length;
  const outcome = await delivered(h, "orderPartialCancel");
  await drain(h, since);
  return outcome;
}

const quantities = (order: NormalizedMarketplaceOrder | undefined) => order?.lines.map((line) => [line.externalSku, line.quantity]);
const inboxOf = (h: Harness, type: string) => h.memory.tables.marketplaceInboxEvent.rows.filter((row) => row.eventType === type);

describe("[P] a part of the order was cancelled", () => {
  it("[P1] the order is read again from a job, and the host is told what is left of it", async () => {
    const { h, http, told, created, refused, orderId } = await placed(requestsPlatform({ detail: [detailOf(AFTER)] }));
    const since = h.queued.length;
    await delivered(h, "orderPartialCancel");
    expect(http.count(DETAIL_PATH)).toBe(0);
    await drain(h, since);

    expect(http.count(DETAIL_PATH)).toBe(1);
    expect(told.map(({ clientId, orderId: changed }) => [clientId, changed])).toEqual([[TENANT, orderId]]);
    expect(quantities(told[0]?.order)).toEqual([["menu-1", 2]]);
    expect(created).toHaveLength(1);
    expect(refused).toEqual([]);
  });

  it("[P2] the host is told how much 99Food refunded, in cents, beside the total 99Food states", async () => {
    const { h, told } = await placed(requestsPlatform({ detail: [detailOf(AFTER)] }));
    await partial(h);

    expect(told).toHaveLength(1);
    expect(told[0]!.order).toMatchObject({ refundedCents: 1500, totalCents: 3500 });
  });

  it("[P3] a second partial hands the whole order again, never a difference", async () => {
    const later1 = { ...AFTER, order_items: [burger({ submit_refund_amount: 2 }), juice({ submit_refund_amount: 1 })] };
    const { h, told } = await placed(requestsPlatform({ detail: [detailOf(AFTER), detailOf(later1)] }));
    await partial(h);
    later(h, MINUTE);
    await partial(h);

    expect(told.map(({ order }) => quantities(order))).toEqual([[["menu-1", 2]], [["menu-1", 1]]]);
  });

  it("[P4] [guard] the same delivery resent is the same event", async () => {
    const { h } = await placed(requestsPlatform({ detail: [detailOf(AFTER)] }));
    await partial(h);
    expect(await delivered(h, "orderPartialCancel")).toEqual({ kind: "duplicate" });
  });

  it.each([
    ["nothing is left", NOTHING_LEFT],
    ["99Food already calls it cancelled", { ...AFTER, status: 901 }],
  ])("[P5] when %s the host is told no change, and only orderCancel cancels the order", async (_name, after) => {
    const { h, http, told, refused, orderId } = await placed(requestsPlatform({ detail: [detailOf(after)] }));
    await partial(h);
    expect(http.count(DETAIL_PATH)).toBeGreaterThan(0);
    expect(told).toEqual([]);
    expect(refused).toEqual([]);
    await delivered(h, "orderCancel");

    expect(refused).toEqual([orderId]);
  });

  it("[P6] a read that fails is tried again, and the host is told once", async () => {
    const { h, http, told } = await placed(requestsPlatform({ detail: [timedOut(), detailOf(AFTER)] }));
    await partial(h);

    expect(http.count(DETAIL_PATH)).toBe(2);
    expect(told).toHaveLength(1);
  });

  it("[P7] a read that never works leaves the event owed, not done", async () => {
    const { h, http, told } = await placed(requestsPlatform({ detail: [answer(10100, "system busy")] }));
    await partial(h);

    expect(http.count(DETAIL_PATH)).toBe(3);
    expect(told).toEqual([]);
    expect(inboxOf(h, "orderPartialCancel")).toMatchObject([{ status: "FAILED" }]);
  });

  it("[P8] a host that fails is told again", async () => {
    const { h, told } = await placed(requestsPlatform({ detail: [detailOf(AFTER)] }), 1);
    await partial(h);

    expect(told).toHaveLength(2);
    expect(inboxOf(h, "orderPartialCancel")).toMatchObject([{ status: "PROCESSED" }]);
  });

  it("[P9] of an order whose orderNew never came, it brings the order in as it is now", async () => {
    const { h, told, created } = await changing(requestsPlatform({ detail: [detailOf(AFTER)] }));
    await partial(h);

    expect(created.map(quantities)).toEqual([[["menu-1", 2]]]);
    expect(told).toEqual([]);
  });

  it("[P10] [guard] a host that binds no hook: the event is recorded and 99Food is not asked", async () => {
    const { h, http } = await withOrder(requestsPlatform({ detail: [detailOf(AFTER)] }));
    expect(await partial(h)).toMatchObject({ kind: "ignored" });
    expect(http.count(DETAIL_PATH)).toBe(0);
  });
});

describe("beside the contract's rows", () => {
  it.each([
    ["nothing is left", NOTHING_LEFT],
    ["99Food already calls it cancelled", { ...AFTER, status: 901 }],
  ])("when %s the event ends settled, so the sweeps do not read it again", async (_name, after) => {
    const { h, http } = await placed(requestsPlatform({ detail: [detailOf(after)] }));
    await partial(h);
    expect(inboxOf(h, "orderPartialCancel")).toMatchObject([{ status: "IGNORED" }]);
    later(h, 60 * MINUTE);
    const since = h.queued.length;
    await sweeps(h);
    await drain(h, since);

    expect(http.count(DETAIL_PATH)).toBe(1);
  });

  it("an event whose three tries failed is read again after the reconciliation, and the host is told", async () => {
    const { h, told } = await placed(requestsPlatform({ detail: [timedOut(), timedOut(), timedOut(), detailOf(AFTER)] }));
    await partial(h);
    expect(told).toEqual([]);
    later(h, 60 * MINUTE);
    const since = h.queued.length;
    for (const owed of await h.engine.retryable()) await h.engine.reprocess(owed);
    await drain(h, since);

    expect(told).toHaveLength(1);
    expect(inboxOf(h, "orderPartialCancel")).toMatchObject([{ status: "PROCESSED" }]);
  });

  it("an order that already ended here is not told of a change", async () => {
    const { h, told } = await placed(requestsPlatform({ detail: [detailOf(AFTER)] }));
    await delivered(h, "orderCancel");
    await partial(h);

    expect(told).toEqual([]);
    expect(inboxOf(h, "orderPartialCancel")).toMatchObject([{ status: "IGNORED" }]);
  });

  it("an order another store holds is told to neither", async () => {
    const { h, http, told, created } = await changing(requestsPlatform({ detail: [detailOf(AFTER)] }));
    await connect(h, "tenant-2", "shop-2");
    await arrive(h, "store", "tenant-2", "shop-2");
    await partial(h);

    expect(http.count(DETAIL_PATH)).toBe(1);
    expect(created).toHaveLength(1);
    expect(told).toEqual([]);
    expect(inboxOf(h, "orderPartialCancel")).toMatchObject([{ status: "IGNORED" }]);
  });

  it("with no order_price, the total is the order's as placed: the refund is stated, never taken off", async () => {
    const { h, told } = await placed(requestsPlatform({ detail: [detailOf({ ...AFTER, price: { refund_price: 1500 }, promotions: [] })] }));
    await partial(h);

    expect(told[0]?.order).toMatchObject({ totalCents: 3500, refundedCents: 1500 });
  });
});
