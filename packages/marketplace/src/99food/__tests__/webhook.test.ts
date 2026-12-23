import { createHash, createHmac } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import type { WireRoute } from "@12-apps/wiring";

import type { MarketplaceAdapter } from "../../core/adapter";
import { MARKETPLACE_FETCH_ORDER_JOB, type FetchOrderJobPayload } from "../../core/fetch-order";
import { MARKETPLACE_CANCELLATION_REASONS_JOB, type CancellationReasonsJobPayload } from "../../core/order-reasons";
import { createIfoodAdapter } from "../../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../../ifood/en-US";
import { createKeetaAdapter } from "../../keeta";
import { KEETA_ADAPTER_COPY_EN_US } from "../../keeta/en-US";
import { createApiMarketplace } from "../../server";
import { MARKETPLACE_SERVER_COPY_EN_US } from "../../server/en-US";
import { TENANT, createHarness, ifoodEvent, ifoodPlaced, scriptedHttp, type Harness } from "../../__tests__/harness";
import { createNinetyNineFoodAdapter, NINETY_NINE_FOOD_PROVIDER } from "..";
import { NINETY_NINE_FOOD_ADAPTER_COPY_EN_US } from "../en-US";
import { APP_ID, APP_SECRET, SHOP } from "./open-platform";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness (`createHarness`) inside the case; nothing is shared. */

/**
 * FUT-7706: 99Food's Open Platform webhook, driven through the engine's real
 * routes: raw bytes and a header in, status and body out, inbox row behind.
 *
 * "guard" in a title: the row already held before the ticket and must stay so.
 */

const P = NINETY_NINE_FOOD_PROVIDER;
const OK = { status: 200, body: { errno: 0, errmsg: "ok" } } as const;
const REFUSED = { status: 401, body: { error: "unauthorized" } } as const;
const STORE_KEY = "made-up store key";
const APP = { clientId: APP_ID, clientSecret: APP_SECRET, webhookSecret: null };
/** 19 digits: `JSON.parse` would change the last ones. */
const ORDER = "5764607801871631353";
const APPLY = "5764607801871631999";
const TASK = "5764607801871632111";
const SENT_AT = 1592970557;
const ATTEMPT = { attempt: 1, maxAttempts: 3 };

const APP_DOOR = "/webhooks/marketplace/:provider";
const STORE_DOOR = "/webhooks/marketplace/:tenantSlug/:provider";

/** 99Food's `didi-header-sign`: MD5 of the raw body followed by the secret. */
const signed = (raw: string, secret = APP_SECRET) => createHash("md5").update(raw + secret, "utf8").digest("hex");

/** One delivery's raw text. `data` is JSON text, so ids keep their digits; `shop: null` leaves `app_shop_id` out. */
function delivery(type: string, data: string, options: { shop?: string | null; at?: number } = {}): string {
  const shop = options.shop === undefined ? SHOP : options.shop;
  const named = shop === null ? "" : `"app_shop_id":${JSON.stringify(shop)},`;
  return `{"app_id":${APP_ID},${named}"type":"${type}","timestamp":${options.at ?? SENT_AT},"data":${data}}`;
}
const onlyId = (order = ORDER) => `{"order_id":${order}}`;
const orderNew = (order = ORDER) =>
  delivery(
    "orderNew",
    `{"order_id":${order},"order_info":{"order_id":${order},"status":100,"remark":"sem cebola, pão à parte","shop":{"app_shop_id":"${SHOP}"},"order_items":[]}}`,
  );

type HarnessOptions = Pick<NonNullable<Parameters<typeof createHarness>[0]>, "lifecycle">;

/**
 * The adapter with its order read answered by the case. Reading 99Food's own
 * order is FUT-7707's; what the engine does with the order once read is not.
 */
function adapterReading(): MarketplaceAdapter {
  const adapter = createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_EN_US });
  const ifood = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
  return {
    ...adapter,
    fetchOrder: async (_ctx, { externalOrderId }) => {
      const order = ifood.normalize(ifoodPlaced(externalOrderId))?.order;
      return order ? { kind: "order", order: { ...order, provider: P } } : { kind: "retry", reason: "no order" };
    },
  };
}

function harness(options: HarnessOptions = {}): Harness {
  return createHarness({
    // No case may call a marketplace while it answers one.
    http: scriptedHttp(() => {
      throw new Error("the webhook called out");
    }),
    dedupeQueue: true,
    cancellationHooks: true,
    appCredentials: () => APP,
    adapters: [
      createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US }),
      adapterReading(),
      createKeetaAdapter({ copy: KEETA_ADAPTER_COPY_EN_US, apiBaseUrl: { PRODUCTION: "https://keeta.test", SANDBOX: "https://keeta-sandbox.test" } }),
    ],
    ...options,
  });
}

/** A harness whose store is linked to 99Food's shop `SHOP`. */
async function linked(options: HarnessOptions & { webhookSecret?: string | null } = {}): Promise<Harness> {
  const { webhookSecret = STORE_KEY, ...rest } = options;
  const h = harness(rest);
  await h.connect(P, { webhookSecret });
  h.patchIntegration({ externalMerchantId: SHOP });
  // What connecting queues (`apply-opt-in.test.ts`) is no webhook's: a case reads its own delivery's jobs.
  h.queued.length = 0;
  h.enqueued.length = 0;
  return h;
}

function send(h: Harness, path: string, raw: string, headers: Record<string, string>) {
  const api = createApiMarketplace({
    engine: h.engine,
    copy: MARKETPLACE_SERVER_COPY_EN_US,
    tenantBySlug: async (slug) => (slug === "loja" ? TENANT : null),
    logger: { info: () => undefined, warn: (message) => h.logged.push({ level: "warn", message }), error: () => undefined },
  });
  const route = api.routes.find((candidate) => candidate.path === path) as WireRoute<unknown>;
  return route.handle({
    actor: undefined,
    params: path === STORE_DOOR ? { tenantSlug: "loja", provider: P } : { provider: P },
    query: {},
    request: new Request("https://host.test/hook", { method: "POST", body: raw, headers }),
  });
}

/** A delivery to the app's one address, as 99Food sends it. */
const toApp = (h: Harness, raw: string, signature: string | null = signed(raw)) =>
  send(h, APP_DOOR, raw, signature === null ? {} : { "didi-header-sign": signature });
/** A delivery to the store's own address. */
const toStore = (h: Harness, raw: string, signature: string | null = signed(raw, STORE_KEY)) =>
  send(h, STORE_DOOR, raw, signature === null ? {} : { "didi-header-sign": signature });

interface InboxRow {
  clientId: string | null;
  eventId: string;
  eventType: string;
  externalOrderId: string | null;
  status: string;
  error: string | null;
  attempts: number;
}
/** The deliveries recorded, without the marker the engine itself writes for a cancellation that found no order. */
const inbox = (h: Harness) =>
  (h.memory.tables.marketplaceInboxEvent.rows as unknown as InboxRow[]).filter((row) => !row.eventId.startsWith("engine:"));
const fetchJobs = (h: Harness) =>
  h.queued.filter((job) => job.name === MARKETPLACE_FETCH_ORDER_JOB).map((job) => job.payload as unknown as FetchOrderJobPayload);

/** An order the store already holds, written straight to the table: reading 99Food's order is FUT-7707's. */
const holding = (h: Harness, status: "AWAITING" | "ACCEPTED") =>
  h.seedAcceptance({
    clientId: TENANT,
    orderId: "order-1",
    provider: P,
    externalOrderId: ORDER,
    status,
    confirmedAt: null,
    cancellationStatus: null,
  });

describe("the signature: MD5(raw body + secret) in `didi-header-sign`", () => {
  it("[S1] the app's key opens the app's address", async () => {
    const h = await linked();
    expect(await toApp(h, orderNew())).toEqual(OK);
    expect(inbox(h)).toHaveLength(1);
  });

  it("[S2] the store's key opens the store's address", async () => {
    const h = await linked();
    expect(await toStore(h, orderNew())).toEqual(OK);
    expect(inbox(h)).toHaveLength(1);
  });

  it("[S3] the app's key does not open the address of a store with its own key (guard)", async () => {
    const h = await linked();
    const raw = orderNew();
    expect(await toStore(h, raw, signed(raw))).toEqual(REFUSED);
    expect(inbox(h)).toEqual([]);
  });

  it("[S4] a forged signature is refused and records nothing (guard)", async () => {
    const h = await linked();
    const raw = orderNew();
    expect(await toApp(h, raw, signed(raw, "another secret"))).toEqual(REFUSED);
    expect(await toStore(h, raw, signed(raw, "another secret"))).toEqual(REFUSED);
    expect(inbox(h)).toEqual([]);
  });

  it("[S5] one changed byte of a signed body is refused (guard)", async () => {
    const h = await linked();
    const raw = orderNew();
    expect(await toApp(h, raw.replace("sem cebola", "com cebola"), signed(raw))).toEqual(REFUSED);
    expect(inbox(h)).toEqual([]);
  });

  it("[S6] a missing signature is refused (guard)", async () => {
    const h = await linked();
    expect(await toApp(h, orderNew(), null)).toEqual(REFUSED);
    expect(await toStore(h, orderNew(), null)).toEqual(REFUSED);
    expect(inbox(h)).toEqual([]);
  });

  it("[S7] a signature of the wrong length is refused, not a crash (guard)", async () => {
    const h = await linked();
    const raw = orderNew();
    for (const wrong of ["a", signed(raw).slice(0, 31), `${signed(raw)}0`]) {
      expect(await toApp(h, raw, wrong)).toEqual(REFUSED);
    }
    expect(inbox(h)).toEqual([]);
  });

  it("[S8] upper-case hex is the same signature", async () => {
    const h = await linked();
    const raw = orderNew();
    expect(await toApp(h, raw, signed(raw).toUpperCase())).toEqual(OK);
    expect(inbox(h)).toHaveLength(1);
  });

  it("[S9] the signature covers the bytes sent: spacing, key order and escapes a re-serialization would change", async () => {
    const h = await linked();
    const raw = `{ "type" : "orderCancel",\n "data":{"order_id":${ORDER}}, "note":"p\\u00e3o \\/ maçã",\t"app_shop_id":"${SHOP}", "timestamp":1.592970557e9, "app_id":${APP_ID} }`;
    expect(await toApp(h, raw)).toEqual(OK);
    expect(inbox(h)[0]).toMatchObject({ externalOrderId: ORDER, eventType: "orderCancel" });
  });

  it("[S10] a store with no secret refuses everything, even a body signed with an empty one (guard)", async () => {
    const h = await linked({ webhookSecret: null });
    const raw = orderNew();
    expect(await toStore(h, raw, null)).toEqual(REFUSED);
    expect(await toStore(h, raw, signed(raw, ""))).toEqual(REFUSED);
    expect(inbox(h)).toEqual([]);
  });

  it("[S11] Open Delivery's header no longer opens it", async () => {
    const h = await linked();
    const raw = `{"orderId":"od-1","eventType":"CANCELLED","eventId":"e-1"}`;
    const old = createHmac("sha256", STORE_KEY).update(raw, "utf8").digest("hex");
    expect(await send(h, STORE_DOOR, raw, { "x-app-signature": old })).toEqual(REFUSED);
  });
});

describe("the body", () => {
  it("[B1] a 19-digit order id reaches the row exact", async () => {
    const h = await linked();
    await toApp(h, orderNew());
    expect(inbox(h)[0]?.externalOrderId).toBe(ORDER);
  });

  it("[B2] `data` sent as a JSON string is read like the object", async () => {
    const h = await linked();
    expect(await toApp(h, delivery("orderCancel", JSON.stringify(onlyId())))).toEqual(OK);
    expect(inbox(h)[0]).toMatchObject({ externalOrderId: ORDER, eventType: "orderCancel", status: "PROCESSED" });
  });

  it("[B3] the string and the object form of one event are one event", async () => {
    const h = await linked();
    await toApp(h, delivery("orderCancel", onlyId()));
    await toApp(h, delivery("orderCancel", JSON.stringify(onlyId())));
    expect(inbox(h)).toHaveLength(1);
  });

  it("[B4] `data` that is unreadable text is recorded and acknowledged, never refused", async () => {
    const h = await linked();
    expect(await toApp(h, delivery("orderCancel", JSON.stringify("{not json")))).toEqual(OK);
    expect(inbox(h)[0]).toMatchObject({ externalOrderId: null, status: "IGNORED" });
  });

  it("[B5] a body with no `type` is acknowledged and records nothing", async () => {
    const h = await linked();
    expect(await toApp(h, `{"app_id":${APP_ID},"app_shop_id":"${SHOP}"}`)).toEqual(OK);
    expect(inbox(h)).toEqual([]);
  });

  it("[B6] unreadable JSON is a 400 and records nothing (guard)", async () => {
    const h = await linked();
    expect(await toApp(h, "{not json")).toEqual({ status: 400, body: { error: "invalid_json" } });
    expect(inbox(h)).toEqual([]);
  });

  it("[B7] signed unreadable JSON on the store's address is a 400 too", async () => {
    const h = await linked();
    expect(await toStore(h, "{not json")).toEqual({ status: 400, body: { error: "invalid_json" } });
    expect(inbox(h)).toEqual([]);
  });
});

describe("where each event type goes", () => {
  it("[R1] orderNew waits, PENDING, for its order to be read, and queues that job", async () => {
    const h = await linked();
    expect(await toApp(h, orderNew())).toEqual(OK);
    expect(inbox(h)[0]).toMatchObject({ clientId: TENANT, eventType: "orderNew", status: "PENDING", error: "order details to fetch" });
    expect(fetchJobs(h)).toHaveLength(1);
    expect(h.created).toEqual([]);
  });

  it("[R2] orderConfirm (accepted in 99Food's own app) accepts the held order", async () => {
    const h = await linked();
    await holding(h, "AWAITING");
    const stub = `{"order_id":${ORDER},"order_info":{"receive_address":null}}`;
    expect(await toApp(h, delivery("orderConfirm", stub))).toEqual(OK);
    expect(h.acceptance("order-1")).toMatchObject({ status: "ACCEPTED", confirmedAt: expect.any(Date) });
  });

  it("[R3] orderConfirm echoing our own confirm queues no second confirm", async () => {
    const h = await linked();
    await holding(h, "ACCEPTED");
    await toApp(h, delivery("orderConfirm", onlyId()));
    expect(h.acceptance("order-1")).toMatchObject({ status: "ACCEPTED", confirmedAt: expect.any(Date) });
    expect(h.enqueued).toEqual([]);
  });

  it("[R4] orderCancel cancels the held order", async () => {
    const h = await linked();
    await holding(h, "ACCEPTED");
    expect(await toApp(h, delivery("orderCancel", onlyId()))).toEqual(OK);
    expect(h.acceptance("order-1")?.status).toBe("REJECTED");
    expect(inbox(h)).toMatchObject([{ eventType: "orderCancel", status: "PROCESSED" }]);
  });

  it("[R5] orderFinish concludes the held order", async () => {
    const h = await linked({ lifecycle: ["moved"] });
    await holding(h, "ACCEPTED");
    expect(await toApp(h, delivery("orderFinish", onlyId()))).toEqual(OK);
    expect(h.lifecycleCalls.map((call) => [call.orderId, call.event.lifecycle])).toEqual([["order-1", "CONCLUDED"]]);
  });

  const recordedOnly: readonly [row: string, type: string, data: string, order: string | null, owner: string][] = [
    ["R6", "orderReady", onlyId(), ORDER, "nobody: the store's own step"],
    ["R7", "orderPartialCancel", onlyId(), ORDER, "the cancellation tickets"],
    ["R10", "deliveryStatus", `{"order_id":${ORDER},"delivery_status":160,"rider_name":"x"}`, ORDER, "FUT-7713"],
    ["R11", "shopStatus", `{"store_status":1}`, null, "FUT-7709"],
    ["R12", "uploadMenuTaskStatus", `{"taskID":${TASK},"status":1}`, null, "the menu tickets"],
    ["R13", "autoOnlineResult", `{"result":0,"err_code":1,"reason":"x"}`, null, "nobody yet"],
    ["R14", "somethingNew", `{"order_id":${ORDER}}`, ORDER, "nobody: an unknown type"],
  ];
  for (const [row, type, data, order, owner] of recordedOnly) {
    it(`[${row}] ${type} is recorded, acknowledged and acts on nothing (${owner})`, async () => {
      const h = await linked({ lifecycle: ["moved"] });
      await holding(h, "ACCEPTED");
      const before = { ...h.acceptance("order-1") };
      expect(await toApp(h, delivery(type, data))).toEqual(OK);
      expect(inbox(h)).toMatchObject([{ clientId: TENANT, eventType: type, externalOrderId: order, status: "IGNORED" }]);
      expect(h.acceptance("order-1")).toEqual(before);
      expect([h.queued, h.enqueued, h.lifecycleCalls]).toEqual([[], [], []]);
    });
  }

  it("[R8] orderCancelApply opens a dispute on the held order, which stays as it is", async () => {
    const h = await linked({ lifecycle: ["moved"] });
    await holding(h, "ACCEPTED");
    const before = { ...h.acceptance("order-1") };
    const data = `{"order_id":${ORDER},"apply_id":${APPLY},"apply_reason":"x","reason_list":[]}`;
    expect(await toApp(h, delivery("orderCancelApply", data))).toEqual(OK);
    expect(inbox(h)).toMatchObject([{ clientId: TENANT, eventType: "orderCancelApply", externalOrderId: ORDER, status: "PROCESSED" }]);
    expect(await h.engine.disputes({ clientId: TENANT, orderIds: ["order-1"] })).toMatchObject([{ disputeId: APPLY, status: "OPEN" }]);
    expect(h.acceptance("order-1")).toEqual(before);
    expect([h.queued, h.enqueued, h.lifecycleCalls]).toEqual([[], [], []]);
  });

  it("[R9] orderRefundApply opens a dispute on the held order, which stays as it is", async () => {
    const h = await linked({ lifecycle: ["moved"] });
    await holding(h, "ACCEPTED");
    const before = { ...h.acceptance("order-1") };
    const data = `{"order_id":${ORDER},"apply_id":${APPLY},"apply_reason":"x","images":[]}`;
    expect(await toApp(h, delivery("orderRefundApply", data))).toEqual(OK);
    expect(inbox(h)).toMatchObject([{ clientId: TENANT, eventType: "orderRefundApply", externalOrderId: ORDER, status: "PROCESSED" }]);
    expect(await h.engine.disputes({ clientId: TENANT, orderIds: ["order-1"] })).toMatchObject([{ status: "OPEN", timeoutAction: "ACCEPT_CANCELLATION" }]);
    expect(h.acceptance("order-1")).toEqual(before);
    expect([h.queued, h.enqueued, h.lifecycleCalls]).toEqual([[], [], []]);
  });

  it("[R15] shopBindStatus names no app_shop_id: recorded with no store", async () => {
    const h = await linked();
    expect(await toApp(h, delivery("shopBindStatus", `{"appShopIDList":["${SHOP}"],"bindStatus":"bind"}`, { shop: null }))).toEqual(OK);
    expect(inbox(h)).toMatchObject([{ clientId: null, eventType: "shopBindStatus", status: "IGNORED" }]);
  });

  it("[R16] imageAuditStatus names no app_shop_id and carries a list: recorded with no store", async () => {
    const h = await linked();
    expect(await toApp(h, delivery("imageAuditStatus", `[{"url":"x","status":1}]`, { shop: null }))).toEqual(OK);
    expect(inbox(h)).toMatchObject([{ clientId: null, eventType: "imageAuditStatus", status: "IGNORED" }]);
  });
});

describe("whose store it is", () => {
  it("[M1] an unknown app_shop_id is acknowledged, logged and recorded with no store", async () => {
    const h = await linked();
    await holding(h, "AWAITING");
    expect(await toApp(h, delivery("orderCancel", onlyId(), { shop: "shop-nobody" }))).toEqual(OK);
    expect(inbox(h)).toMatchObject([{ clientId: null, status: "IGNORED", externalOrderId: ORDER }]);
    expect(h.logged.some((line) => line.level === "warn" && line.message.includes("no single store holds"))).toBe(true);
    expect(h.acceptance("order-1")?.status).toBe("AWAITING");
  });

  it("[M2] an order event with no app_shop_id touches no store", async () => {
    const h = await linked();
    await holding(h, "AWAITING");
    expect(await toApp(h, delivery("orderCancel", onlyId(), { shop: null }))).toEqual(OK);
    expect(inbox(h)).toMatchObject([{ clientId: null }]);
    expect(h.acceptance("order-1")?.status).toBe("AWAITING");
  });

  it("[M3] a disabled connection keeps the event PENDING and acts on nothing", async () => {
    const h = await linked();
    await holding(h, "AWAITING");
    h.patchIntegration({ enabled: false });
    expect(await toApp(h, delivery("orderCancel", onlyId()))).toEqual(OK);
    expect(inbox(h)).toMatchObject([{ clientId: TENANT, status: "PENDING", error: "integration is not enabled" }]);
    expect(h.acceptance("order-1")?.status).toBe("AWAITING");
  });

  it("[M4] an archived connection holds no shop: recorded with no store", async () => {
    const h = await linked();
    h.patchIntegration({ archivedAt: h.clock.at });
    expect(await toApp(h, orderNew())).toEqual(OK);
    expect(inbox(h)).toMatchObject([{ clientId: null, status: "IGNORED" }]);
    expect(fetchJobs(h)).toEqual([]);
  });

  it("[M5] an unsigned delivery for an unknown shop is still refused (guard)", async () => {
    const h = await linked();
    expect(await toApp(h, delivery("orderNew", onlyId(), { shop: "shop-nobody" }), null)).toEqual(REFUSED);
    expect(inbox(h)).toEqual([]);
  });
});

describe("the same delivery twice, and two deliveries that only look alike", () => {
  it("[D1] a resend is acknowledged with the same body and acts once", async () => {
    const h = await linked();
    expect(await toApp(h, orderNew())).toEqual(OK);
    expect(await toApp(h, orderNew())).toEqual(OK);
    expect(inbox(h)).toHaveLength(1);
    expect(fetchJobs(h)).toHaveLength(1);
  });

  it("[D2] a resend stamped with a new timestamp is still the same order event", async () => {
    const h = await linked();
    for (const type of ["orderConfirm", "orderCancel", "orderFinish", "orderReady"]) {
      await toApp(h, delivery(type, onlyId()));
      await toApp(h, delivery(type, onlyId(), { at: SENT_AT + 60 }));
    }
    expect(inbox(h).map((row) => row.eventType)).toEqual(["orderConfirm", "orderCancel", "orderFinish", "orderReady"]);
  });

  it("[D3] an application repeated every 2 minutes is one event; a second application is another", async () => {
    const h = await linked();
    const apply = (id: string, at: number) => delivery("orderCancelApply", `{"order_id":${ORDER},"apply_id":${id}}`, { at });
    await toApp(h, apply(APPLY, SENT_AT));
    await toApp(h, apply(APPLY, SENT_AT + 120));
    await toApp(h, apply("5764607801871631998", SENT_AT + 240));
    expect(inbox(h)).toHaveLength(2);
  });

  it("[D4] every step of one order's courier is its own event, a repeated status included", async () => {
    const h = await linked();
    const step = (status: number, at: number) => delivery("deliveryStatus", `{"order_id":${ORDER},"delivery_status":${status}}`, { at });
    for (const [index, status] of [120, 180, 130, 180, 160].entries()) await toApp(h, step(status, SENT_AT + index));
    await toApp(h, step(160, SENT_AT + 4));
    expect(inbox(h)).toHaveLength(5);
  });

  it("[D5] two partial cancellations of one order are two events", async () => {
    const h = await linked();
    await toApp(h, delivery("orderPartialCancel", onlyId()));
    await toApp(h, delivery("orderPartialCancel", onlyId(), { at: SENT_AT + 90 }));
    await toApp(h, delivery("orderPartialCancel", onlyId(), { at: SENT_AT + 90 }));
    expect(inbox(h)).toHaveLength(2);
  });

  it("[D6] store events that name no order never collapse across shops, moments or contents", async () => {
    const h = await linked();
    const status = (value: number, options: { shop?: string; at?: number } = {}) => delivery("shopStatus", `{"store_status":${value}}`, options);
    await toApp(h, status(1));
    await toApp(h, status(3));
    await toApp(h, status(1, { at: SENT_AT + 60 }));
    await toApp(h, status(1, { shop: "shop-2" }));
    await toApp(h, status(1));
    expect(inbox(h)).toHaveLength(4);
  });

  it("[D7] every type of one order is its own event", async () => {
    const h = await linked();
    const types = ["orderNew", "orderConfirm", "orderReady", "orderPartialCancel", "orderFinish", "orderCancel", "deliveryStatus"];
    for (const type of types) await toApp(h, delivery(type, onlyId()));
    expect(inbox(h).map((row) => row.eventType)).toEqual(types);
  });

  it("[D8] two orders whose ids differ in the last digit are two events", async () => {
    const h = await linked();
    await toApp(h, orderNew("5764607801871631353"));
    await toApp(h, orderNew("5764607801871631354"));
    expect(inbox(h).map((row) => row.externalOrderId)).toEqual(["5764607801871631353", "5764607801871631354"]);
  });
});

describe("the order of arrival", () => {
  it("[A1] orderCancel before orderNew: the late order is never created", async () => {
    const h = await linked();
    await toApp(h, delivery("orderCancel", onlyId()));
    expect(await toApp(h, orderNew())).toEqual(OK);
    const [job] = fetchJobs(h);
    await h.engine.runFetchOrder(job!, ATTEMPT);
    expect(h.created).toEqual([]);
  });

  it("[A2] orderFinish before the order is read waits for it, then the sweep looks at it again", async () => {
    const h = await linked({ lifecycle: ["moved"] });
    await toApp(h, orderNew());
    expect(await toApp(h, delivery("orderFinish", onlyId()))).toEqual(OK);
    expect(inbox(h)[1]).toMatchObject({ eventType: "orderFinish", status: "PENDING", error: "lifecycle before its order" });
    expect(h.lifecycleCalls).toEqual([]);

    await h.engine.runFetchOrder(fetchJobs(h)[0]!, ATTEMPT);
    h.patchAcceptance(String(h.memory.tables.marketplaceAcceptance.rows[0]?.orderId), { status: "ACCEPTED" });
    for (const row of await h.engine.retryable()) await h.engine.reprocess(row);
    expect(h.lifecycleCalls.map((call) => call.event.lifecycle)).toEqual(["CONCLUDED"]);
  });

  it("[A3] orderConfirm before the order is read waits for it, and accepts it on arrival", async () => {
    const h = await linked();
    await toApp(h, orderNew());
    expect(await toApp(h, delivery("orderConfirm", onlyId()))).toEqual(OK);
    expect(inbox(h)[1]).toMatchObject({ eventType: "orderConfirm", status: "PENDING", error: "confirmed before its order" });

    await h.engine.runFetchOrder(fetchJobs(h)[0]!, ATTEMPT);
    // The job the ingest queues reads the waiting confirmation back (`capabilities.marketplaceConfirms`).
    const owed = h.conformityJobs.filter((job) => job.name === MARKETPLACE_CANCELLATION_REASONS_JOB);
    for (const job of owed) await h.engine.runCancellationReasons(job.payload as CancellationReasonsJobPayload, ATTEMPT);
    expect(h.memory.tables.marketplaceAcceptance.rows).toMatchObject([{ externalOrderId: ORDER, status: "ACCEPTED" }]);
  });

  it("[A4] one delivery arriving twice at the same time is one row, one job, two acknowledgments", async () => {
    const h = await linked();
    expect(await Promise.all([toApp(h, orderNew()), toApp(h, orderNew())])).toEqual([OK, OK]);
    expect(inbox(h)).toHaveLength(1);
    expect(fetchJobs(h)).toHaveLength(1);
  });

  it("[A5] orderNew and orderCancel at the same time leave the order uncreated", async () => {
    const h = await linked();
    expect(await Promise.all([toApp(h, orderNew()), toApp(h, delivery("orderCancel", onlyId()))])).toEqual([OK, OK]);
    for (const job of fetchJobs(h)) await h.engine.runFetchOrder(job, ATTEMPT);
    expect(h.created).toEqual([]);
    expect(inbox(h).map((row) => row.status).sort()).toEqual(["IGNORED", "PROCESSED"]);
  });
});

describe("the answer, a failure, and what an event costs", () => {
  it("[F1] a failure is a 500 without errno 0; the resend is acknowledged; the sweep finishes the work", async () => {
    const h = await linked();
    await holding(h, "ACCEPTED");
    const table = h.memory.tables.marketplaceAcceptance;
    const find = table.findFirst.bind(table);
    table.findFirst = async () => {
      throw new Error("the database is away");
    };
    const raw = delivery("orderCancel", onlyId());

    const answer = await toApp(h, raw);
    expect(answer).toMatchObject({ status: 500 });
    expect(answer.body).not.toHaveProperty("errno");
    expect(inbox(h)).toMatchObject([{ status: "FAILED", clientId: TENANT }]);

    table.findFirst = find;
    expect(await toApp(h, raw)).toEqual(OK);
    for (const row of await h.engine.retryable()) await h.engine.reprocess(row);
    expect(inbox(h)).toMatchObject([{ status: "PROCESSED" }]);
    expect(h.acceptance("order-1")?.status).toBe("REJECTED");
  });

  it("[F2] nothing calls 99Food before the answer, and only orderNew queues a read of the order", async () => {
    const h = await linked();
    for (const type of ["orderNew", "orderConfirm", "orderReady", "orderFinish", "orderPartialCancel", "orderCancel"]) {
      expect(await toApp(h, delivery(type, onlyId()))).toEqual(OK);
    }
    expect(h.http.requests).toEqual([]);
    expect(fetchJobs(h)).toHaveLength(1);
  });

  it("[F3] an event costs the queries iFood's same event costs, no more", async () => {
    const food = await linked();
    await holding(food, "AWAITING");
    const ifood = harness();
    await ifood.connect("IFOOD", { webhookSecret: STORE_KEY });
    await ifood.seedAcceptance({ clientId: TENANT, orderId: "order-1", provider: "IFOOD", externalOrderId: "i-1", status: "AWAITING", confirmedAt: null, cancellationStatus: null });

    const event = ifood.engine.normalize("IFOOD", ifoodEvent("i-1", "CAN"))!;
    const target = await ifood.engine.target(TENANT, "IFOOD");
    const settings = target?.enabled ? { autoAccept: target.autoAccept, ackSlaSeconds: target.ackSlaSeconds } : null;
    const allowed = countQueries(ifood);
    await ifood.engine.deliver({ clientId: TENANT, event, payload: ifoodEvent("i-1", "CAN"), settings });

    const target99 = await food.engine.target(TENANT, P);
    const payload = food.engine.parseDelivery(P, delivery("orderCancel", onlyId()));
    const event99 = food.engine.normalize(P, payload);
    expect(event99).not.toBeNull();
    const spent = countQueries(food);
    await food.engine.deliver({
      clientId: TENANT,
      event: event99!,
      payload,
      settings: { autoAccept: target99!.autoAccept, ackSlaSeconds: target99!.ackSlaSeconds },
    });
    expect(spent()).toBeGreaterThan(0);
    expect(spent()).toBeLessThanOrEqual(allowed());
  });

  it("[F5] a host that does not register 99Food takes nothing at either address (guard)", async () => {
    const h = createHarness({ appCredentials: () => APP, adapters: [createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US })] });
    const unknown = { status: 404, body: { error: "unknown_provider" } };
    expect([await toApp(h, orderNew()), await toStore(h, orderNew())]).toEqual([unknown, unknown]);
    expect([inbox(h), h.queued, h.created]).toEqual([[], [], []]);
  });

  it("[F4] iFood and Keeta keep their own header, answer and reading (guard)", async () => {
    const { engine } = harness();
    const only = (name: string) => (asked: string) => (asked === name ? "given" : null);
    expect(engine.readSignature("KEETA", only("x-app-signature"))).toBe("given");
    expect(engine.readSignature("IFOOD", only("x-ifood-signature"))).toBe("given");
    expect([engine.answerBody("KEETA"), engine.answerBody("IFOOD")]).toEqual([null, null]);
    expect(engine.normalize("KEETA", { orderId: "k-1", eventType: "CANCELLED", eventId: "e-1" })).toMatchObject({ cancelled: true, eventId: "e-1" });
    expect(engine.normalize("IFOOD", ifoodPlaced("i-1"))).toMatchObject({ externalOrderId: "i-1", eventId: "evt-i-1" });
  });
});

/** Count every table call from now on; the answer is read when asked. */
function countQueries(h: Harness): () => number {
  const tables = Object.values(h.memory.tables) as unknown as Record<string, (...args: unknown[]) => unknown>[];
  const methods = ["findUnique", "findFirst", "findMany", "create", "update", "updateMany", "upsert", "deleteMany", "count"];
  const spies = tables.flatMap((table) => methods.filter((name) => typeof table[name] === "function").map((name) => vi.spyOn(table, name)));
  return () => spies.reduce((sum, spy) => sum + spy.mock.calls.length, 0);
}
