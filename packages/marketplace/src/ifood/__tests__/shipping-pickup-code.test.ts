import { describe, expect, it } from "vitest";

import type { AdapterCallContext, MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import type { ShippingConnection } from "../../core/shipping";
import { IFOOD_SHIPPING } from "../shipping-calls";
import { ifoodShippingOrderDetails } from "../shipping-order-read";
import { ifoodDocumentedOrder } from "./fixtures";

/**
 * FUT-7398: the pickup code of an order iFood's courier carries, for either
 * kind of run (an order on the platform, or one Shipping made off it). The
 * order read serves `delivery.pickupCode`; the bound calls check a code the
 * courier says at the counter. Measured on the Teste (C) merchant on
 * 2026-12-18: the code is served from the create on, and the check answers 412
 * with an empty body while no courier is assigned. iFood is a scripted fake.
 */

const NOW = new Date("2026-12-18T12:00:00.000Z");
const ORDER = "5e2d40ee-0c1a-4f53-9a3e-2b8f0f6d7a11";
const ORDER_API = "https://merchant-api.ifood.com.br/order/v1.0/orders";

function context(answer: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse | Promise<MarketplaceHttpResponse>) {
  const requests: MarketplaceHttpRequest[] = [];
  const ctx: AdapterCallContext = {
    http: async (request) => {
      requests.push(request);
      return request.url.endsWith("/oauth/token") ? { status: 200, body: JSON.stringify({ accessToken: "tok", expiresIn: 21600 }) } : answer(request);
    },
    credentials: { clientId: "delivery-app", clientSecret: "secret", webhookSecret: null },
    environment: "PRODUCTION",
    tokens: new Map(),
    now: NOW,
  };
  return { ctx, calls: () => requests.filter((r) => !r.url.endsWith("/oauth/token")) };
}

/** The Shipping calls bound to a connection whose every call uses `ctx`. */
function bound(ctx: AdapterCallContext) {
  const connection: ShippingConnection = { clientId: "store-1", provider: "IFOOD", merchantId: "merchant-1", context: () => ctx };
  return IFOOD_SHIPPING.bind(connection);
}

const order = (delivery: unknown) => ({ ...ifoodDocumentedOrder(), id: ORDER, salesChannel: "POS", delivery });

describe("the order read serves the pickup code", () => {
  it("reads delivery.pickupCode, as the order details serve it", async () => {
    const { ctx } = context(() => ({ status: 200, body: JSON.stringify(order({ deliveredBy: "IFOOD", pickupCode: "0331" })) }));

    expect(await ifoodShippingOrderDetails(ctx, ORDER)).toMatchObject({ kind: "order", order: { id: ORDER, pickupCode: "0331" } });
  });

  it("answers null while iFood serves no code, or no delivery at all", async () => {
    const none = context(() => ({ status: 200, body: JSON.stringify(order({ deliveredBy: "IFOOD" })) }));
    expect(await ifoodShippingOrderDetails(none.ctx, ORDER)).toMatchObject({ kind: "order", order: { pickupCode: null } });

    const bare = context(() => ({ status: 200, body: JSON.stringify({ id: ORDER }) }));
    expect(await ifoodShippingOrderDetails(bare.ctx, ORDER)).toMatchObject({ kind: "order", order: { pickupCode: null } });
  });

  it("is what the bound orderDetails answers", async () => {
    const { ctx, calls } = context(() => ({ status: 200, body: JSON.stringify(order({ pickupCode: "0331" })) }));

    expect(await bound(ctx).orderDetails(ORDER)).toMatchObject({ kind: "order", order: { pickupCode: "0331" } });
    expect(calls()[0]).toMatchObject({ method: "GET", url: `${ORDER_API}/${ORDER}` });
  });
});

describe("the bound calls check a pickup code", () => {
  it("POSTs the code to the order's validatePickupCode and reads the verdict", async () => {
    const valid = context(() => ({ status: 200, body: '{"valid":true}' }));
    expect(await bound(valid.ctx).validatePickupCode(ORDER, "0331")).toEqual({ kind: "answered", valid: true });
    expect(valid.calls()).toEqual([
      expect.objectContaining({ method: "POST", url: `${ORDER_API}/${ORDER}/validatePickupCode`, body: '{"code":"0331"}' }),
    ]);
    expect(valid.calls()[0]?.headers.Authorization).toBe("Bearer tok");

    const wrong = context(() => ({ status: 200, body: '{"valid":false}' }));
    expect(await bound(wrong.ctx).validatePickupCode(ORDER, "9999")).toEqual({ kind: "answered", valid: false });
  });

  it("answers the 412 of an order with no courier yet as a refusal with that status, never a verdict", async () => {
    const { ctx } = context(() => ({ status: 412, body: "" }));

    expect(await bound(ctx).validatePickupCode(ORDER, "0331")).toEqual({ kind: "refused", status: 412, message: "" });
  });

  it("answers a 5xx and a lost call as a retry", async () => {
    const down = context(() => ({ status: 503, body: "busy" }));
    expect(await bound(down.ctx).validatePickupCode(ORDER, "0331")).toMatchObject({ kind: "retry" });

    const lost = context(() => Promise.reject(new Error("socket hang up")));
    expect(await bound(lost.ctx).validatePickupCode(ORDER, "0331")).toEqual({ kind: "retry", reason: "socket hang up" });
  });
});
