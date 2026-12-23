import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { AdapterCallContext, MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import { createNinetyNineFoodAdapter, NINETY_NINE_FOOD_PROVIDER } from "..";
import { NINETY_NINE_FOOD_ADAPTER_COPY_EN_US } from "../en-US";
import { NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR } from "../pt-BR";
import { normalizeNinetyNineFoodEvent, verifyNinetyNineFoodSignature } from "../webhook";
import { SPEC_MERCHANT_ID, foodEvent } from "./fixtures";
import { APP_ID, APP_SECRET, SHOP, answer, tokenAnswer } from "./open-platform";
import { ORDER_ID } from "./order-bodies";

/**
 * The 99Food adapter called by hand. Its webhook, its order and its order calls
 * are contracted in `./webhook.test.ts`, `./normalize.test.ts`,
 * `./fetch-order.test.ts` and `./order-*.test.ts`. The engine-level journey
 * (webhook → fetch → aceite → confirm → cancel) is `./engine.test.ts`.
 */

const adapter = () =>
  createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_EN_US });

describe("normalizeNinetyNineFoodEvent", () => {
  it.each(["orderNew", "orderConfirm", "orderCancel", "orderFinish"])("records an %s that names no order, and asks nothing of the engine", (type) => {
    const event = normalizeNinetyNineFoodEvent({ ...foodEvent(type), data: {} }, NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR);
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

/** A context whose store token is on file at 99Food and whose order calls answer `said`, recording every request. */
function context(said: MarketplaceHttpResponse) {
  const recorded: MarketplaceHttpRequest[] = [];
  const ctx: AdapterCallContext = {
    http: async (request) => {
      recorded.push(request);
      return request.url.endsWith("/authtoken/get") ? tokenAnswer("tok", Date.parse("2030-01-01T00:00:00.000Z")) : said;
    },
    credentials: { clientId: APP_ID, clientSecret: APP_SECRET, webhookSecret: null },
    environment: "SANDBOX",
    tokens: new Map(),
    now: new Date("2026-11-13T12:00:00.000Z"),
    merchantId: SHOP,
  };
  return { ctx, requests: recorded };
}

const BASE = "https://openapi.99food.com";
const orderUrl = (call: string): string => `${BASE}/v1/order/order/${call}`;
const ref = { externalOrderId: ORDER_ID, externalDisplayId: "12345", hostOrderCode: "order-1", placedAt: new Date("2026-11-13T11:00:00.000Z") };

describe("the 99Food adapter", () => {
  it("offers no catalogue: 99Food never reads a menu we serve", () => {
    expect(adapter().catalogue).toBeUndefined();
  });

  it("[P1] states its capabilities and serves 99Food's twelve merchant reasons, offline", () => {
    const subject = adapter();
    expect(subject.provider).toBe("NINETY_NINE_FOOD");
    expect(subject.capabilities).toEqual({
      apiConfirm: true,
      apiCancel: true,
      cancelAfterAccept: true,
      asyncCancellationOutcome: false,
      perOrderAppLink: false,
      confirmTakesPreparationTime: false,
      cancellationAnswerWindowMs: 300_000,
      statusSteps: ["READY", "HANDED_OVER"],
      statusAfterConfirm: true,
      webhookAnswerStatus: 200,
      webhookAnswerBody: { errno: 0, errmsg: "ok" },
      marketplaceConfirms: true,
      disputes: true,
    });
    expect(subject.cancellationReasons()).toHaveLength(12);
    expect(subject.cancellationReasons().filter((reason) => reason.itemUnavailable).map((r) => r.code)).toEqual(["1010"]);
    expect(subject.appLink({ externalOrderId: ORDER_ID, externalDisplayId: null })).toBe("https://merchant.99app.com/pt-BR/manager");
  });

  it("labels every reason in both packs", () => {
    for (const pack of [NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR, NINETY_NINE_FOOD_ADAPTER_COPY_EN_US]) {
      const subject = createNinetyNineFoodAdapter({ copy: pack });
      for (const reason of subject.cancellationReasons()) expect(reason.label.trim()).not.toBe("");
    }
  });

  it("[B3] refuses EVERY confirm 99Food says the order's status forbids, whatever its words: a lost-answer duplicate is a harmless alarm", async () => {
    const said = [
      "Order status does not allow this operation.",
      "Order already confirmed",
      "Pedido já foi confirmado",
      "Pedido não confirmado: cancelado pelo cliente",
      "",
    ];
    for (const errmsg of said) {
      const { ctx } = context(answer(12010, errmsg));
      expect(await adapter().confirm(ctx, ref, { preparationMinutes: null })).toMatchObject({ kind: "refused", status: 200 });
    }
  });

  it("confirms with the order's id and the store's token, and never a preparation time", async () => {
    for (const preparationMinutes of [25, null]) {
      const { ctx, requests } = context(answer(0, "ok", "true"));
      expect(await adapter().confirm(ctx, ref, { preparationMinutes })).toEqual({ kind: "accepted" });
      expect(requests[1]).toMatchObject({ method: "POST", url: orderUrl("confirm") });
      expect(requests[1]?.body).toBe(`{"order_id":${ORDER_ID},"auth_token":"tok"}`);
    }
  });

  it("cancels with 99Food's {reason_id, reason}: the reason's words when the store wrote none", async () => {
    const { ctx, requests } = context(answer(0, "ok", "true"));
    const [reason] = adapter().cancellationReasons().filter((r) => r.itemUnavailable);
    const result = await adapter().requestCancellation(ctx, ref, {
      reason: reason!,
      text: "",
      mode: "MANUAL",
      offendingSkus: ["22"],
    });

    expect(result).toEqual({ kind: "accepted" });
    expect(requests[1]?.url).toBe(orderUrl("cancel"));
    expect(requests[1]?.body).toContain(`"order_id":${ORDER_ID}`);
    const body = JSON.parse(requests[1]?.body ?? "{}") as Record<string, unknown>;
    expect(body).toMatchObject({ reason_id: 1010, reason: reason!.label });
    expect(Object.keys(body).sort()).toEqual(["auth_token", "order_id", "reason", "reason_id"]);
  });

  it("reads the cancel's own answer: `data: true` is done, `data: false` and a 12010 are refused", async () => {
    const [reason] = adapter().cancellationReasons();
    const input = { reason: reason!, text: "closing early", mode: "AUTO" as const, offendingSkus: [] };
    for (const [said, kind] of [
      [answer(0, "ok", "true"), "accepted"],
      [answer(0, "ok", "false"), "refused"],
      [answer(12010, "Order status does not allow this operation."), "refused"],
    ] as const) {
      const { ctx, requests } = context(said);
      expect((await adapter().requestCancellation(ctx, ref, input)).kind).toBe(kind);
      expect(JSON.parse(requests[1]?.body ?? "{}")).toMatchObject({ reason: "closing early" });
    }
  });

  it("uses the one base for a production connection too: the credentials say which app it is", async () => {
    const { ctx, requests } = context(answer(0, "ok", "true"));
    await adapter().confirm({ ...ctx, environment: "PRODUCTION" }, ref, { preparationMinutes: null });
    expect(requests).toHaveLength(2);
    expect(requests.every((request) => request.url.startsWith(`${BASE}/`))).toBe(true);
  });
});
