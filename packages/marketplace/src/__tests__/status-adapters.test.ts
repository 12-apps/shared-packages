import { describe, expect, it } from "vitest";

import type { MarketplaceAdapter, StatusStep } from "../core/adapter";
import type { MarketplaceLifecycle } from "../core/types";
import { createNinetyNineFoodAdapter } from "../99food";
import { NINETY_NINE_FOOD_ADAPTER_COPY_EN_US } from "../99food/en-US";
import { foodEvent, specEvent } from "../99food/__tests__/fixtures";
import { answer, tokenAnswer } from "../99food/__tests__/open-platform";
import { ORDER_ID as FOOD_ORDER_ID } from "../99food/__tests__/order-bodies";
import { createKeetaAdapter } from "../keeta";
import { KEETA_ADAPTER_COPY_EN_US } from "../keeta/en-US";
import { createRappiAdapter } from "../rappi";
import { RAPPI_ADAPTER_COPY_EN_US } from "../rappi/en-US";
import { API_BASE as RAPPI_BASE, PORTAL as RAPPI_PORTAL, PORTAL_ORDER_ID, portalOtherEvent, TOKEN_URL } from "../rappi/__tests__/fixtures";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { TENANT, createHarness, scriptedHttp } from "./harness";

/**
 * The three adapters' status halves (FUT-4653, contract §2): which step each
 * marketplace is told, for which kind of order, and which it is not. Each
 * test mounts its own engine with the three adapters registered.
 */

const FIRST = { attempt: 1, maxAttempts: 3 };
const TOKEN = { status: 200, body: JSON.stringify({ accessToken: "t", access_token: "t", expires_in: 3600 }) };

const FOOD_API = "https://openapi.99food.com/v1/";
const isToken = (url: string): boolean => url.endsWith("/token") || url === TOKEN_URL.SANDBOX || url.startsWith(`${FOOD_API}auth/`);

function mounted() {
  const http = scriptedHttp(({ url }) => {
    if (url.startsWith(FOOD_API)) return isToken(url) ? tokenAnswer("t", Date.parse("2030-01-01T00:00:00.000Z")) : answer(0, "ok");
    return isToken(url) ? TOKEN : { status: 202, body: "" };
  });
  const h = createHarness({
    http,
    statusHolds: () => true,
    adapters: [
      createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US }),
      createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_EN_US }),
      createRappiAdapter({
        copy: RAPPI_ADAPTER_COPY_EN_US,
        apiBaseUrl: RAPPI_BASE,
        tokenUrl: TOKEN_URL,
        portalUrl: RAPPI_PORTAL,
        amountUnit: "MAJOR_UNITS",
      }),
    ],
  });
  return { h, http };
}

/** An ACCEPTED acceptance of `provider`, written straight to the table, and its order id. */
async function accepted(
  h: ReturnType<typeof mounted>["h"],
  provider: string,
  externalOrderId: string,
  deliveredBy: "MERCHANT" | "MARKETPLACE" | null,
  row: { confirmedAt?: Date; confirmFailedAt?: Date } = {},
): Promise<string> {
  await h.connect(provider);
  await h.seedAcceptance({
    clientId: TENANT,
    orderId: `order-${provider}`,
    provider,
    externalOrderId,
    status: "ACCEPTED",
    deliveredBy,
    ...row,
  });
  return `order-${provider}`;
}

const run = (h: ReturnType<typeof mounted>["h"], orderId: string, step: StatusStep) =>
  h.engine.runOutbound({ clientId: TENANT, orderId, action: "status", step }, FIRST);

const calls = (http: ReturnType<typeof scriptedHttp>) =>
  http.requests.filter((r) => !isToken(r.url)).map((r) => `${r.method} ${r.url}`);

/** What each event type names, and one of them applied to an order the store holds. */
async function followsLifecycle(input: {
  adapter: MarketplaceAdapter;
  event: (type: string) => unknown;
  names: readonly (readonly [type: string, lifecycle: MarketplaceLifecycle | null])[];
  applied: readonly [type: string, lifecycle: MarketplaceLifecycle];
}): Promise<void> {
  const { provider } = input.adapter;
  const followed = createHarness({ lifecycle: ["moved"], adapters: [input.adapter] });
  await followed.connect(provider);
  await followed.seedAcceptance({
    clientId: TENANT,
    orderId: "o-od",
    provider,
    externalOrderId: "od-1",
    status: "ACCEPTED",
    deliveredBy: "MERCHANT",
  });

  for (const [type, lifecycle] of input.names) {
    const event = followed.engine.normalize(provider, input.event(type));
    expect(event?.eventType).toBe(type);
    expect(event?.lifecycle ?? null).toBe(lifecycle);
  }
  const [type, lifecycle] = input.applied;
  const payload = input.event(type);
  const target = await followed.engine.target(TENANT, provider);
  const outcome = await followed.engine.deliver({
    clientId: TENANT,
    event: followed.engine.normalize(provider, payload)!,
    payload,
    settings: { autoAccept: false, ackSlaSeconds: 300, followStatus: target?.followStatus },
  });

  expect(outcome).toEqual({ kind: "moved", orderId: "o-od", lifecycle });
}

describe("Open Delivery's lifecycle events, through Keeta", () => {
  it("[O12] DISPATCHED and CONCLUDED events name their lifecycle; the engine applies them", async () => {
    await followsLifecycle({
      adapter: createKeetaAdapter({
        copy: KEETA_ADAPTER_COPY_EN_US,
        apiBaseUrl: { PRODUCTION: "https://keeta.test", SANDBOX: "https://keeta-sandbox.test" },
      }),
      event: (type) => specEvent(type, "od-1"),
      names: [["DISPATCHED", "DISPATCHED"], ["CONCLUDED", "CONCLUDED"], ["CONFIRMED", null]],
      applied: ["DISPATCHED", "DISPATCHED"],
    });
  });
});

describe("99Food (Open Platform)", () => {
  const FOOD = (call: string) => `POST ${FOOD_API}order/order/${call}`;
  /** An order 99Food let the store confirm. */
  const confirmedFood = (h: ReturnType<typeof mounted>["h"], deliveredBy: "MERCHANT" | "MARKETPLACE" | null) =>
    accepted(h, "NINETY_NINE_FOOD", FOOD_ORDER_ID, deliveredBy, { confirmedAt: h.clock.at });

  it("[O12] orderFinish names CONCLUDED and no other order event names a step; the engine applies it", async () => {
    await followsLifecycle({
      adapter: createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_EN_US }),
      event: (type) => foodEvent(type, "od-1"),
      names: [["orderFinish", "CONCLUDED"], ["orderReady", null], ["orderConfirm", null]],
      applied: ["orderFinish", "CONCLUDED"],
    });
  });

  it("[P8b] READY is ready; a store's own delivery has no dispatch at 99Food", async () => {
    const { h, http } = mounted();
    const orderId = await confirmedFood(h, "MERCHANT");

    expect((await run(h, orderId, "READY")).kind).toBe("done");
    expect((await run(h, orderId, "DISPATCHED")).kind).toBe("skipped");

    expect(calls(http)).toEqual([FOOD("ready")]);
  });

  it("[S5] waits on the confirm like iFood (statusAfterConfirm): one that failed for good is told no step", async () => {
    const { h, http } = mounted();
    const orderId = await accepted(h, "NINETY_NINE_FOOD", FOOD_ORDER_ID, "MERCHANT", { confirmFailedAt: h.clock.at });

    expect((await run(h, orderId, "READY")).kind).toBe("skipped");
    expect(calls(http)).toEqual([]);
    expect(h.engine.adapter("NINETY_NINE_FOOD")?.capabilities.statusAfterConfirm).toBe(true);
  });

  it.each([
    ["MERCHANT", "delivered"],
    [null, "finish"],
  ] as const)("[P8b] HANDED_OVER for deliveredBy %s calls %s, after its ready", async (deliveredBy, call) => {
    const { h, http } = mounted();
    const orderId = await confirmedFood(h, deliveredBy);

    expect((await run(h, orderId, "HANDED_OVER")).kind).toBe("done");

    expect(calls(http)).toEqual([FOOD("ready"), FOOD(call)]);
  });

  it("[P8b] a fleet bag is not handed over by the store, and is not dispatched by it either", async () => {
    const { h, http } = mounted();
    const orderId = await confirmedFood(h, "MARKETPLACE");

    expect((await run(h, orderId, "HANDED_OVER")).kind).toBe("skipped");
    expect((await run(h, orderId, "DISPATCHED")).kind).toBe("skipped");
    expect((await run(h, orderId, "READY")).kind).toBe("done");

    expect(calls(http)).toEqual([FOOD("ready")]);
  });

  it("a take-out is never dispatched", async () => {
    const { h, http } = mounted();
    const orderId = await confirmedFood(h, null);

    expect((await run(h, orderId, "DISPATCHED")).kind).toBe("skipped");
    expect(calls(http)).toEqual([]);
  });
});

describe("Rappi", () => {
  it("[O11] maps no lifecycle: an `event` payload stays an event the engine does not follow", () => {
    const { h } = mounted();
    const event = h.engine.normalize("RAPPI", portalOtherEvent());
    expect(event?.lifecycle ?? null).toBeNull();
  });

  it("[P14] READY is a POST to ready-for-pickup; DISPATCHED and HANDED_OVER have no endpoint", async () => {
    const { h, http } = mounted();
    const orderId = await accepted(h, "RAPPI", PORTAL_ORDER_ID, "MARKETPLACE");

    expect((await run(h, orderId, "READY")).kind).toBe("done");
    expect((await run(h, orderId, "DISPATCHED")).kind).toBe("skipped");
    expect((await run(h, orderId, "HANDED_OVER")).kind).toBe("skipped");

    expect(calls(http)).toEqual([`POST ${RAPPI_BASE.SANDBOX}/orders/${PORTAL_ORDER_ID}/ready-for-pickup`]);
    expect(http.requests.find((r) => r.url.endsWith("ready-for-pickup"))?.headers["x-authorization"]).toBe("Bearer t");
  });
});

describe("the steps each adapter states", () => {
  it("[P14] statusSteps says what each marketplace is told at all", () => {
    const { h } = mounted();
    expect(h.engine.adapter("IFOOD")?.capabilities.statusSteps).toEqual(["READY", "DISPATCHED"]);
    expect(h.engine.adapter("NINETY_NINE_FOOD")?.capabilities.statusSteps).toEqual(["READY", "HANDED_OVER"]);
    expect(h.engine.adapter("RAPPI")?.capabilities.statusSteps).toEqual(["READY"]);
  });
});
