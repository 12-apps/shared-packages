import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { AdapterCallContext, MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import { createNinetyNineFoodAdapter, NINETY_NINE_FOOD_PROVIDER } from "..";
import { NINETY_NINE_FOOD_ADAPTER_COPY_EN_US } from "../en-US";
import { NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR } from "../pt-BR";
import { normalizeNinetyNineFoodEvent, verifyNinetyNineFoodSignature } from "../webhook";
import { API_BASE, SPEC_MERCHANT_ID, SPEC_ORDER_ID, foodEvent } from "./fixtures";

/**
 * The 99Food adapter. Its order calls are Open Delivery v1.7.1's; its webhook
 * and its order are the Open Platform's, contracted in `./webhook.test.ts`,
 * `./normalize.test.ts` and `./fetch-order.test.ts`. The engine-level journey (webhook → fetch
 * → aceite → confirm → cancel) is `./engine.test.ts`.
 */

const adapter = () =>
  createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_EN_US });

describe("normalizeNinetyNineFoodEvent", () => {
  it.each(["orderNew", "orderConfirm", "orderCancel", "orderFinish"])("records an %s that names no order, and asks nothing of the engine", (type) => {
    const event = normalizeNinetyNineFoodEvent({ ...foodEvent(type), data: {} }, { missingStreetNumber: "s/n" });
    expect(event).toEqual({
      provider: NINETY_NINE_FOOD_PROVIDER,
      eventId: expect.stringContaining(`${SPEC_MERCHANT_ID}:${type}:1592970557:`),
      eventType: type,
      externalMerchantId: SPEC_MERCHANT_ID,
      externalOrderId: null,
      order: null,
      cancelled: false,
    });
  });
});

describe("verifyNinetyNineFoodSignature (didi-header-sign: hex MD5 of the body followed by the secret)", () => {
  const body = JSON.stringify(foodEvent("orderNew"));
  const signed = createHash("md5").update(`${body}client-secret`, "utf8").digest("hex");

  it("accepts the body signed with the client secret, and refuses it altered or unsigned", () => {
    expect(verifyNinetyNineFoodSignature(body, signed, "client-secret")).toBe(true);
    expect(verifyNinetyNineFoodSignature(`${body} `, signed, "client-secret")).toBe(false);
    expect(verifyNinetyNineFoodSignature(body, null, "client-secret")).toBe(false);
    expect(verifyNinetyNineFoodSignature(body, signed, "another-secret")).toBe(false);
  });

  it("[N4] refuses every delivery while no secret is configured", () => {
    expect(verifyNinetyNineFoodSignature(body, null, null)).toBe(false);
    expect(verifyNinetyNineFoodSignature(body, signed, null)).toBe(false);
  });

  it("is read from the didi-header-sign header", () => {
    const headers: Record<string, string> = { "didi-header-sign": signed };
    expect(adapter().readSignature((name) => headers[name] ?? null)).toBe(signed);
  });
});

/** A context answering each request through `answer`, recording them. */
function context(answer: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse) {
  const recorded: MarketplaceHttpRequest[] = [];
  const ctx: AdapterCallContext = {
    http: async (request) => {
      recorded.push(request);
      return answer(request);
    },
    credentials: { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null },
    environment: "SANDBOX",
    tokens: new Map(),
    now: new Date("2026-11-13T12:00:00.000Z"),
  };
  return { ctx, requests: recorded };
}

/** The sandbox URL of the spec order's resource. */
const orderUrl = (action: string): string => `${API_BASE}/v1/orders/${SPEC_ORDER_ID}/${action}`;
const TOKEN = { status: 200, body: JSON.stringify({ access_token: "tok", token_type: "bearer", expires_in: 3600 }) };
const ref = { externalOrderId: SPEC_ORDER_ID, externalDisplayId: "12345", hostOrderCode: "order-1", placedAt: new Date("2026-11-13T11:00:00.000Z") };

describe("the 99Food adapter", () => {
  it("offers no catalogue: 99Food never reads a menu we serve", () => {
    expect(adapter().catalogue).toBeUndefined();
  });

  it("[P1] states its capabilities and serves Open Delivery's eleven merchant reasons, offline", () => {
    const subject = adapter();
    expect(subject.provider).toBe("NINETY_NINE_FOOD");
    expect(subject.capabilities).toEqual({
      apiConfirm: true,
      apiCancel: true,
      cancelAfterAccept: true,
      asyncCancellationOutcome: true,
      perOrderAppLink: false,
      confirmTakesPreparationTime: true,
      cancellationAnswerWindowMs: 300_000,
      statusSteps: ["READY", "DISPATCHED", "HANDED_OVER"],
      webhookAnswerStatus: 200,
      webhookAnswerBody: { errno: 0, errmsg: "ok" },
      marketplaceConfirms: true,
    });
    expect(subject.cancellationReasons()).toHaveLength(11);
    expect(subject.cancellationReasons().filter((reason) => reason.itemUnavailable).map((r) => r.code)).toEqual([
      "UNAVAILABLE_ITEM",
    ]);
    expect(subject.appLink({ externalOrderId: SPEC_ORDER_ID, externalDisplayId: null })).toBe("https://merchant.99app.com/pt-BR/manager");
  });

  it("labels every reason in both packs", () => {
    for (const pack of [NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR, NINETY_NINE_FOOD_ADAPTER_COPY_EN_US]) {
      const subject = createNinetyNineFoodAdapter({ copy: pack });
      for (const reason of subject.cancellationReasons()) expect(reason.label.trim()).not.toBe("");
    }
  });

  it("[B3] refuses EVERY confirm 422, whatever its problem says: a lost-answer duplicate is a harmless alarm", async () => {
    const titles = [
      "Order already cancelled",
      "Pedido não pode ser confirmado",
      "Pedido não confirmado: cancelado pelo cliente",
      "Order cannot be confirmed: it was cancelled",
      "Order already confirmed",
      "Pedido já foi confirmado",
    ];
    const bodies = ["{}", "not json", ...titles.map((title) => JSON.stringify({ title, status: 422 }))];
    for (const body of bodies) {
      const { ctx } = context((request) => (request.url.endsWith("/oauth/token") ? TOKEN : { status: 422, body }));
      expect(await adapter().confirm(ctx, ref, { preparationMinutes: null })).toMatchObject({ kind: "refused", status: 422 });
    }
  });

  it("confirms with the spec's OrderConfirmed body, the preparation time only when stated", async () => {
    const { ctx, requests } = context((request) => (request.url.endsWith("/oauth/token") ? TOKEN : { status: 202, body: "" }));
    expect(await adapter().confirm(ctx, ref, { preparationMinutes: 25 })).toEqual({ kind: "accepted" });
    expect(requests[1]?.url).toBe(orderUrl("confirm"));
    expect(JSON.parse(requests[1]?.body ?? "{}")).toEqual({
      orderExternalCode: "order-1",
      createdAt: "2026-11-13T12:00:00.000Z",
      preparationTime: 25,
    });

    const unstated = context((request) => (request.url.endsWith("/oauth/token") ? TOKEN : { status: 202, body: "" }));
    expect(await adapter().confirm(unstated.ctx, ref, { preparationMinutes: null })).toEqual({ kind: "accepted" });
    expect(JSON.parse(unstated.requests[1]?.body ?? "{}")).not.toHaveProperty("preparationTime");
  });

  it("requests a cancellation with the spec's RequestCancelled body {reason, code, mode}", async () => {
    const { ctx, requests } = context((request) => (request.url.endsWith("/oauth/token") ? TOKEN : { status: 202, body: "" }));
    const [reason] = adapter().cancellationReasons().filter((r) => r.code === "UNAVAILABLE_ITEM");
    const result = await adapter().requestCancellation(ctx, ref, {
      reason: reason!,
      text: "",
      mode: "MANUAL",
      offendingSkus: ["22"],
    });

    expect(result).toEqual({ kind: "accepted" });
    expect(requests[1]?.url).toBe(orderUrl("requestCancellation"));
    expect(JSON.parse(requests[1]?.body ?? "{}")).toEqual({
      reason: "Item unavailable",
      code: "UNAVAILABLE_ITEM",
      mode: "MANUAL",
    });
  });

  it("reads a 422 CancellationError: already CANCELLED is done, CANCELLATION_REQUEST_DENIED is refused", async () => {
    const [reason] = adapter().cancellationReasons();
    const input = { reason: reason!, text: "closing early", mode: "AUTO" as const, offendingSkus: [] };
    for (const [status, kind] of [
      ["CANCELLED", "accepted"],
      ["CANCELLATION_REQUEST_DENIED", "refused"],
    ] as const) {
      const { ctx, requests } = context((request) =>
        request.url.endsWith("/oauth/token")
          ? TOKEN
          : { status: 422, body: JSON.stringify({ title: "x", status: 422, cancellationStatus: status }) },
      );
      expect((await adapter().requestCancellation(ctx, ref, input)).kind).toBe(kind);
      expect(JSON.parse(requests[1]?.body ?? "{}")).toMatchObject({ reason: "closing early", mode: "AUTO" });
    }
  });

  it("uses the one base for a production connection too: the credentials say which app it is", async () => {
    const { ctx, requests } = context((request) => (request.url.endsWith("/oauth/token") ? TOKEN : { status: 202, body: "" }));
    await adapter().confirm({ ...ctx, environment: "PRODUCTION" }, ref, { preparationMinutes: null });
    expect(requests.every((request) => request.url.startsWith(`${API_BASE}/`))).toBe(true);
  });
});
