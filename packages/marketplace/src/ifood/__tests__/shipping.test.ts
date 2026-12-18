import { describe, expect, it } from "vitest";

import type { AdapterCallContext, MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import { scriptedHttp } from "../../__tests__/scripted-http";
import {
  IFOOD_SHIPPING_TOKEN_REFRESH_AHEAD_MS,
  ifoodCancelRequestDriver,
  ifoodRequestDriver,
  ifoodShippingQuoteForAddress,
  ifoodShippingQuoteForOrder,
  ifoodShippingRetryDelayMs,
  ifoodShippingTracking,
} from "../shipping";
import { ifoodShippingCancel, ifoodShippingCancellationReasons, ifoodShippingCreateOrder, type IfoodShippingOrderInput } from "../shipping-orders";
import {
  ifoodShippingAcceptAddressChange,
  ifoodShippingConfirmAddress,
  ifoodShippingDenyAddressChange,
  ifoodShippingRequestAddressChange,
  ifoodShippingSafeDelivery,
} from "../shipping-address";
import { readIfoodShippingEvent } from "../shipping-events";
import { ifoodShippingOrderDetails } from "../shipping-order-read";
import { ifoodDocumentedOrder } from "./fixtures";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its own context; nothing is shared. */

/**
 * FUT-5667 / FUT-5666: iFood's Shipping module ("Sob Demanda"). The contract
 * table, written before the client: every documented answer of every endpoint
 * the client calls, and the reliability bar of the Shipping homologation (a
 * retry never makes a second delivery). iFood is a scripted fake.
 */

const NOW = new Date("2026-12-04T12:00:00.000Z");
const API = "https://merchant-api.ifood.com.br/shipping/v1.0";
const MERCHANT = "6b487a27-c4fc-4f26-b05e-3967c2331882";
const ORDER = "522e4d7e-0ce1-44f3-8cc7-73a9f190a5e8";
const KEY = "pedido-123:create";
const QUOTE = { id: "57cd1046-2e06-446f-a2dd-18a518212c3c", expiresAt: new Date("2026-12-05T12:00:00.000Z") };

const QUOTE_BODY = {
  id: QUOTE.id,
  expirationAt: "2026-12-05T12:00:00Z",
  createdAt: "2026-12-04T12:00:00Z",
  distance: 3000,
  preparationTime: 60,
  quote: { grossValue: 7.99, discount: 1, raise: 0.5, netValue: 7.49 },
  deliveryTime: { min: 1200, max: 1800 },
  hasPaymentMethods: true,
  paymentMethods: [{ id: "pm-1", brand: "Visa", liability: "IFOOD", paymentType: "OFFLINE", method: "CREDIT" }],
};

/** FUT-6914: measured on iFood's test merchant (2026-12-13), not documented; none of them transient. */
const MEASURED_CODES = ["OrderAlreadyHasRequestedDriver", "RequestDriverUnavailable", "OrderStatusInvalid"];

const LOST = "iFood Shipping request sent, no answer";
const errorBody = (code: string): string => JSON.stringify({ code, message: "Fulano, (11) 99999-9999", details: [code] });

function context(answer: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse | Promise<MarketplaceHttpResponse>) {
  const http = scriptedHttp((request) =>
    request.url.endsWith("/oauth/token") ? { status: 200, body: JSON.stringify({ accessToken: "tok", expiresIn: 21600 }) } : answer(request),
  );
  const ctx: AdapterCallContext = {
    http: http.http,
    credentials: { clientId: "delivery-app", clientSecret: "secret", webhookSecret: null },
    environment: "PRODUCTION",
    tokens: new Map(),
    now: NOW,
  };
  const calls = () => http.requests.filter((r) => !r.url.endsWith("/oauth/token"));
  const grants = () => http.requests.filter((r) => r.url.endsWith("/oauth/token"));
  return { ctx, calls, grants };
}

const INPUT: IfoodShippingOrderInput = {
  customer: { name: "Maria Souza", phone: "+55 (11) 98765-4321" },
  delivery: {
    merchantFeeCents: 599,
    preparationTimeSeconds: 900,
    quote: QUOTE,
    address: {
      postalCode: "01310-100",
      streetNumber: "100",
      streetName: "Avenida Paulista",
      complement: "Apto 4",
      neighborhood: "Bela Vista",
      city: "São Paulo",
      state: "SP",
      country: "BR",
      latitude: -23.5505,
      longitude: -46.6333,
    },
  },
  items: [{ id: "item-1", name: "Hambúrguer", quantity: 2, unitPriceCents: 2500, optionsPriceCents: 300 }],
  displayId: "A4BC",
};

describe("quote (deliveryAvailabilities)", () => {
  it("quotes an address off the platform and reads the money as cents", async () => {
    const { ctx, calls } = context(() => ({ status: 200, body: JSON.stringify(QUOTE_BODY) }));

    const result = await ifoodShippingQuoteForAddress(ctx, MERCHANT, { latitude: -23.5505, longitude: -46.6333 });

    expect(calls()[0]?.method).toBe("GET");
    const url = new URL(calls()[0]?.url ?? "");
    expect(`${url.origin}${url.pathname}`).toBe(`${API}/merchants/${MERCHANT}/deliveryAvailabilities`);
    expect([...url.searchParams]).toEqual([
      ["latitude", "-23.5505"],
      ["longitude", "-46.6333"],
    ]);
    expect(calls()[0]?.headers.Authorization).toBe("Bearer tok");
    expect(result).toEqual({
      kind: "quote",
      quote: {
        id: QUOTE.id,
        expiresAt: new Date("2026-12-05T12:00:00Z"),
        createdAt: new Date("2026-12-04T12:00:00Z"),
        distanceMeters: 3000,
        preparationTimeSeconds: 60,
        grossCents: 799,
        discountCents: 100,
        raiseCents: 50,
        netCents: 749,
        deliveryTimeSeconds: { min: 1200, max: 1800 },
        paymentMethods: [{ method: "CREDIT", paymentType: "OFFLINE", brand: "Visa", liability: "IFOOD" }],
      },
    });
  });

  it("quotes an order placed on the platform by its order id", async () => {
    const { ctx, calls } = context(() => ({ status: 200, body: JSON.stringify({ ...QUOTE_BODY, preparationTime: undefined }) }));

    const result = await ifoodShippingQuoteForOrder(ctx, ORDER);

    expect(calls()[0]?.url).toBe(`${API}/orders/${ORDER}/deliveryAvailabilities`);
    expect(result.kind === "quote" && result.quote.preparationTimeSeconds).toBeNull();
  });

  it.each([
    ["BadRequest", false],
    ["BadRequestMerchant", false],
    ["DeliveryDistanceTooHigh", false],
    ["OffOpeningHours", true],
    ["OriginNotFound", false],
    ["ServiceAreaMismatch", false],
    ["HighDemand", true],
    ["MerchantStatusAvailability", false],
    ["InvalidPaymentMethods", false],
    ["SaturatedOfflinePayment", false],
    ["NRELimitExceeded", true],
    ["UnavailableFleet", true],
  ])("answers the documented 400 %s as unavailable, naming the code and not echoing the message", async (code, transient) => {
    const { ctx } = context(() => ({ status: 400, body: errorBody(code) }));

    expect(await ifoodShippingQuoteForAddress(ctx, MERCHANT, { latitude: -23.5, longitude: -46.6 })).toEqual({
      kind: "unavailable",
      status: 400,
      code,
      transient,
    });
  });

  it("names an undocumented 400 code UNKNOWN", async () => {
    const { ctx } = context(() => ({ status: 400, body: errorBody("<script>") }));

    expect(await ifoodShippingQuoteForOrder(ctx, ORDER)).toEqual({ kind: "unavailable", status: 400, code: "UNKNOWN", transient: false });
  });

  it.each(MEASURED_CODES)("names the measured 400 %s on the order's quote, not transient", async (code) => {
    const { ctx } = context(() => ({ status: 400, body: errorBody(code) }));

    expect(await ifoodShippingQuoteForOrder(ctx, ORDER)).toEqual({ kind: "unavailable", status: 400, code, transient: false });
  });

  it.each([429, 500, 503])("answers %s as a retry", async (status) => {
    const { ctx } = context(() => ({ status, body: errorBody("InternalServerError") }));

    expect(await ifoodShippingQuoteForOrder(ctx, ORDER)).toEqual({ kind: "retry", reason: `iFood Shipping answered ${status}` });
  });

  it("answers a 403 (the store never authorized the app) as a refusal without iFood's body", async () => {
    const { ctx } = context(() => ({ status: 403, body: "forbidden for merchant x" }));

    expect(await ifoodShippingQuoteForOrder(ctx, ORDER)).toEqual({ kind: "refused", status: 403, message: "iFood Shipping answered 403" });
  });

  it("answers a 200 without a quote id as a retry", async () => {
    const { ctx } = context(() => ({ status: 200, body: "{}" }));

    expect(await ifoodShippingQuoteForOrder(ctx, ORDER)).toEqual({ kind: "retry", reason: "iFood Shipping answered a quote without an id" });
  });

  it("refuses coordinates out of range before calling iFood", async () => {
    const { ctx, calls } = context(() => ({ status: 200, body: JSON.stringify(QUOTE_BODY) }));

    expect(await ifoodShippingQuoteForAddress(ctx, MERCHANT, { latitude: 91, longitude: 0 })).toEqual({ kind: "invalid", reason: "COORDINATES" });
    expect(calls()).toEqual([]);
  });

  it("answers a lost GET as a retry: a read creates nothing", async () => {
    const { ctx } = context(() => Promise.reject(new Error("timeout")));

    expect(await ifoodShippingQuoteForOrder(ctx, ORDER)).toEqual({ kind: "retry", reason: "iFood Shipping read got no answer" });
  });

  it.each([408, 500, 502, 504])("answers a read's %s as a retry: a read changes nothing", async (status) => {
    const { ctx } = context(() => ({ status, body: "" }));

    expect(await ifoodShippingQuoteForOrder(ctx, ORDER)).toEqual({ kind: "retry", reason: `iFood Shipping answered ${status}` });
  });
});

describe("requestDriver and cancelRequestDriver (an order on the platform)", () => {
  it("posts the quote id with the caller's idempotency key and answers 202 as requested", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    expect(await ifoodRequestDriver(ctx, { externalOrderId: ORDER, quote: QUOTE, idempotencyKey: KEY })).toEqual({ kind: "requested" });
    const [call] = calls();
    expect(call?.method).toBe("POST");
    expect(call?.url).toBe(`${API}/orders/${ORDER}/requestDriver`);
    expect(call?.headers["Idempotency-Key"]).toBe(KEY);
    expect(JSON.parse(call?.body ?? "")).toEqual({ quoteId: QUOTE.id });
  });

  it("never sends an expired quote", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));
    const quote = { ...QUOTE, expiresAt: NOW };

    expect(await ifoodRequestDriver(ctx, { externalOrderId: ORDER, quote, idempotencyKey: KEY })).toEqual({ kind: "invalid", reason: "QUOTE_EXPIRED" });
    expect(calls()).toEqual([]);
  });

  it.each(["", "a b", "x".repeat(256)])("refuses a missing or malformed idempotency key (%#) before calling iFood", async (idempotencyKey) => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    expect(await ifoodRequestDriver(ctx, { externalOrderId: ORDER, quote: QUOTE, idempotencyKey })).toEqual({ kind: "invalid", reason: "IDEMPOTENCY_KEY" });
    expect(calls()).toEqual([]);
  });

  it("answers a request whose answer was lost as uncertain, never as a plain retry", async () => {
    const { ctx, calls } = context(() => Promise.reject(new Error("socket hang up")));

    expect(await ifoodRequestDriver(ctx, { externalOrderId: ORDER, quote: QUOTE, idempotencyKey: KEY })).toEqual({
      kind: "uncertain",
      reason: LOST,
    });
    expect(calls()).toHaveLength(1);
  });

  it.each([408, 500, 502, 504])("answers a request answered %s as uncertain: iFood may have applied it", async (status) => {
    const { ctx } = context(() => ({ status, body: "" }));

    expect(await ifoodRequestDriver(ctx, { externalOrderId: ORDER, quote: QUOTE, idempotencyKey: KEY })).toEqual({
      kind: "uncertain",
      reason: `iFood Shipping answered ${status}`,
    });
  });

  it.each([425, 429, 503])("answers a request answered %s as a retry: iFood did not process it", async (status) => {
    const { ctx } = context(() => ({ status, body: "" }));

    expect(await ifoodRequestDriver(ctx, { externalOrderId: ORDER, quote: QUOTE, idempotencyKey: KEY })).toEqual({
      kind: "retry",
      reason: `iFood Shipping answered ${status}`,
    });
  });

  it("sends the same key again after a 401 renews the token", async () => {
    const answers = [{ status: 401, body: "" }];
    const { ctx, calls, grants } = context(() => answers.shift() ?? { status: 202, body: "" });

    expect(await ifoodRequestDriver(ctx, { externalOrderId: ORDER, quote: QUOTE, idempotencyKey: KEY })).toEqual({ kind: "requested" });
    expect(calls().map((c) => c.headers["Idempotency-Key"])).toEqual([KEY, KEY]);
    expect(grants()).toHaveLength(2);
  });

  it("answers a 401 then a lost token grant as a retry: nothing was applied", async () => {
    const http = scriptedHttp((request) => {
      if (!request.url.endsWith("/oauth/token")) return { status: 401, body: "" };
      const granted = http.requests.filter((r) => r.url.endsWith("/oauth/token")).length;
      return granted === 1 ? { status: 200, body: JSON.stringify({ accessToken: "tok", expiresIn: 21600 }) } : Promise.reject(new Error("grant lost"));
    });
    const ctx: AdapterCallContext = { ...context(() => ({ status: 202, body: "" })).ctx, http: http.http };

    expect(await ifoodRequestDriver(ctx, { externalOrderId: ORDER, quote: QUOTE, idempotencyKey: KEY })).toEqual({
      kind: "retry",
      reason: "iFood token request got no answer",
    });
  });

  it("sends the same key again when the caller retries, so iFood can drop the duplicate", async () => {
    const answers = [{ status: 503, body: "" }];
    const { ctx, calls } = context(() => answers.shift() ?? { status: 202, body: "" });

    expect(await ifoodRequestDriver(ctx, { externalOrderId: ORDER, quote: QUOTE, idempotencyKey: KEY })).toEqual({
      kind: "retry",
      reason: "iFood Shipping answered 503",
    });
    expect(await ifoodRequestDriver(ctx, { externalOrderId: ORDER, quote: QUOTE, idempotencyKey: KEY })).toEqual({ kind: "requested" });
    expect(calls().map((c) => c.headers["Idempotency-Key"])).toEqual([KEY, KEY]);
  });

  it.each(["MerchantEasyDeliveryDisabled", "BadRequestCustomer", "HighDemand"])("answers the documented 400 %s as unavailable", async (code) => {
    const { ctx } = context(() => ({ status: 400, body: errorBody(code) }));

    const result = await ifoodRequestDriver(ctx, { externalOrderId: ORDER, quote: QUOTE, idempotencyKey: KEY });

    expect(result).toMatchObject({ kind: "unavailable", status: 400, code });
  });

  it.each(MEASURED_CODES)("names the measured 400 %s on requestDriver, not transient", async (code) => {
    const { ctx } = context(() => ({ status: 400, body: errorBody(code) }));

    expect(await ifoodRequestDriver(ctx, { externalOrderId: ORDER, quote: QUOTE, idempotencyKey: KEY })).toEqual({
      kind: "unavailable",
      status: 400,
      code,
      transient: false,
    });
  });

  it("cancels the driver request with no body and the caller's key", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    expect(await ifoodCancelRequestDriver(ctx, { externalOrderId: ORDER, idempotencyKey: "pedido-123:cancel-driver" })).toEqual({ kind: "requested" });
    expect(calls()[0]?.url).toBe(`${API}/orders/${ORDER}/cancelRequestDriver`);
    expect(calls()[0]?.body).toBeUndefined();
    expect(calls()[0]?.headers["Idempotency-Key"]).toBe("pedido-123:cancel-driver");
  });

  it("answers a cancel iFood refused (400 BadRequest) as unavailable", async () => {
    const { ctx } = context(() => ({ status: 400, body: errorBody("BadRequest") }));

    expect(await ifoodCancelRequestDriver(ctx, { externalOrderId: ORDER, idempotencyKey: KEY })).toMatchObject({ kind: "unavailable", code: "BadRequest" });
  });
});

describe("create an order on demand (off the platform)", () => {
  it("posts the documented body: reais, a CUSTOMER phone in parts, no payments, and answers the id and tracking link", async () => {
    const { ctx, calls } = context(() => ({
      status: 202,
      body: JSON.stringify({ id: ORDER, trackingUrl: `https://meupedido.ifood.com.br/${ORDER}` }),
    }));

    const result = await ifoodShippingCreateOrder(ctx, MERCHANT, INPUT, KEY);

    expect(result).toEqual({ kind: "created", id: ORDER, trackingUrl: `https://meupedido.ifood.com.br/${ORDER}` });
    const [call] = calls();
    expect(call?.url).toBe(`${API}/merchants/${MERCHANT}/orders`);
    expect(call?.headers["Idempotency-Key"]).toBe(KEY);
    const body = JSON.parse(call?.body ?? "") as Record<string, unknown>;
    expect(body).toEqual({
      customer: { name: "Maria Souza", phone: { countryCode: "55", areaCode: "11", number: "987654321", type: "CUSTOMER" } },
      delivery: {
        merchantFee: 5.99,
        preparationTime: 900,
        quoteId: QUOTE.id,
        deliveryAddress: {
          postalCode: "01310100",
          streetNumber: "100",
          streetName: "Avenida Paulista",
          complement: "Apto 4",
          neighborhood: "Bela Vista",
          city: "São Paulo",
          state: "SP",
          country: "BR",
          coordinates: { latitude: -23.5505, longitude: -46.6333 },
        },
      },
      items: [{ id: "item-1", name: "Hambúrguer", quantity: 2, unitPrice: 25, price: 50, optionsPrice: 3, totalPrice: 53 }],
      displayId: "A4BC",
    });
    expect(body).not.toHaveProperty("payments");
  });

  /** Every input the engine refuses before calling iFood, with the reason it answers. */
  const REFUSED: ReadonlyArray<[typeof INPUT, string]> = [
    [{ ...INPUT, customer: { ...INPUT.customer, phone: "" } }, "CUSTOMER_PHONE"],
    [{ ...INPUT, customer: { ...INPUT.customer, phone: "12345" } }, "CUSTOMER_PHONE"],
    [{ ...INPUT, customer: { ...INPUT.customer, phone: "987654321" } }, "CUSTOMER_PHONE"],
    [{ ...INPUT, customer: { ...INPUT.customer, phone: "98765-4321" } }, "CUSTOMER_PHONE"],
    [{ ...INPUT, delivery: { ...INPUT.delivery, address: { ...INPUT.delivery.address, streetName: "R".repeat(51) } } }, "ADDRESS"],
    [{ ...INPUT, delivery: { ...INPUT.delivery, address: { ...INPUT.delivery.address, reference: "R".repeat(71) } } }, "ADDRESS"],
    [{ ...INPUT, delivery: { ...INPUT.delivery, address: { ...INPUT.delivery.address, city: "S" } } }, "ADDRESS"],
    [{ ...INPUT, delivery: { ...INPUT.delivery, address: { ...INPUT.delivery.address, streetNumber: "" } } }, "ADDRESS"],
    [{ ...INPUT, delivery: { ...INPUT.delivery, preparationTimeSeconds: -1 } }, "PREPARATION_TIME"],
    [{ ...INPUT, customer: { ...INPUT.customer, name: " " } }, "CUSTOMER_NAME"],
    [{ ...INPUT, delivery: { ...INPUT.delivery, address: { ...INPUT.delivery.address, postalCode: "123" } } }, "ADDRESS"],
    [{ ...INPUT, delivery: { ...INPUT.delivery, address: { ...INPUT.delivery.address, latitude: Number.NaN } } }, "ADDRESS"],
    [{ ...INPUT, delivery: { ...INPUT.delivery, quote: { ...QUOTE, expiresAt: new Date(NOW.getTime() - 1) } } }, "QUOTE_EXPIRED"],
    [{ ...INPUT, delivery: { ...INPUT.delivery, merchantFeeCents: -1 } }, "MERCHANT_FEE"],
    [{ ...INPUT, items: [] }, "ITEMS"],
    [{ ...INPUT, items: [{ ...INPUT.items[0]!, quantity: 0 }] }, "ITEMS"],
    [{ ...INPUT, displayId: "ABCDE" }, "DISPLAY_ID"],
    [{ ...INPUT, callKey: "k".repeat(21) }, "CALL_KEY"],
    [{ ...INPUT, callKey: "" }, "CALL_KEY"],
    [{ ...INPUT, callKey: "run 1" }, "CALL_KEY"],
  ];
  const EXPIRED_QUOTE = { ...QUOTE, expiresAt: new Date(NOW.getTime() - 1) };

  it.each(REFUSED)("refuses an input iFood would reject (%#) before calling it", async (input, reason) => {
    const { ctx, calls } = context(() => ({ status: 202, body: "{}" }));

    expect(await ifoodShippingCreateOrder(ctx, MERCHANT, input, KEY)).toEqual({ kind: "invalid", reason });
    expect(calls()).toEqual([]);
  });

  it("still sends a (deprecated) replay past its quote's expiry, under its own key and quote", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: JSON.stringify({ id: ORDER, trackingUrl: null }) }));
    const expired = { ...INPUT, delivery: { ...INPUT.delivery, quote: { ...QUOTE, expiresAt: new Date(NOW.getTime() - 1) } } };

    expect(await ifoodShippingCreateOrder(ctx, MERCHANT, expired, KEY, { replay: true })).toEqual({ kind: "created", id: ORDER, trackingUrl: null });
    const [call] = calls();
    expect(call?.headers["Idempotency-Key"]).toBe(KEY);
    expect((JSON.parse(call?.body ?? "") as { delivery: { quoteId: string } }).delivery.quoteId).toBe(QUOTE.id);
  });

  // A replay skips the quote's expiry and nothing else: every other refusal still holds on an expired quote.
  it.each(REFUSED.filter(([, reason]) => reason !== "QUOTE_EXPIRED"))(
    "still refuses a replay iFood would reject for another field (%#), before calling it",
    async (input, reason) => {
      const { ctx, calls } = context(() => ({ status: 202, body: "{}" }));
      const replayed = { ...input, delivery: { ...input.delivery, quote: EXPIRED_QUOTE } };

      expect(await ifoodShippingCreateOrder(ctx, MERCHANT, replayed, KEY, { replay: true })).toEqual({ kind: "invalid", reason });
      expect(calls()).toEqual([]);
    },
  );

  it.each(["", "a b", "x".repeat(256)])("still refuses a replay under a missing or malformed idempotency key (%#), before calling it", async (idempotencyKey) => {
    const { ctx, calls } = context(() => ({ status: 202, body: "{}" }));
    const replayed = { ...INPUT, delivery: { ...INPUT.delivery, quote: EXPIRED_QUOTE } };

    expect(await ifoodShippingCreateOrder(ctx, MERCHANT, replayed, idempotencyKey, { replay: true })).toEqual({ kind: "invalid", reason: "IDEMPOTENCY_KEY" });
    expect(calls()).toEqual([]);
  });

  it.each(["PaymentTotalInvalid", "PaymentMethodNotFound", "MerchantEasyDeliveryDisabled", "BadRequestCustomer", "ServiceAreaMismatch"])(
    "answers the documented 400 %s as unavailable",
    async (code) => {
      const { ctx } = context(() => ({ status: 400, body: errorBody(code) }));

      expect(await ifoodShippingCreateOrder(ctx, MERCHANT, INPUT, KEY)).toMatchObject({ kind: "unavailable", code });
    },
  );

  it("sends the per-call key in additionalInfo.metadata, never in metadata.quoteId (FUT-6962)", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: JSON.stringify({ id: ORDER, trackingUrl: null }) }));
    const callKey = "r".repeat(17) + ":12";

    expect(await ifoodShippingCreateOrder(ctx, MERCHANT, { ...INPUT, callKey }, KEY)).toEqual({ kind: "created", id: ORDER, trackingUrl: null });
    const body = JSON.parse(calls()[0]?.body ?? "") as Record<string, unknown>;
    expect(body.additionalInfo).toEqual({ metadata: { callKey } });
    expect(body).not.toHaveProperty("metadata");
    expect(body.delivery).toEqual(expect.not.objectContaining({ metadata: expect.anything() }));
  });

  it("sends no additionalInfo when the create has no key", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: JSON.stringify({ id: ORDER, trackingUrl: null }) }));

    await ifoodShippingCreateOrder(ctx, MERCHANT, INPUT, KEY);
    expect(JSON.parse(calls()[0]?.body ?? "")).not.toHaveProperty("additionalInfo");
  });

  it("answers a create whose answer was lost as uncertain: the delivery may exist", async () => {
    const { ctx } = context(() => Promise.reject(new Error("timeout")));

    expect(await ifoodShippingCreateOrder(ctx, MERCHANT, INPUT, KEY)).toEqual({ kind: "uncertain", reason: LOST });
  });

  it.each([408, 500, 502, 504])("answers a create answered %s as uncertain: the delivery may exist", async (status) => {
    const { ctx } = context(() => ({ status, body: errorBody("InternalServerError") }));

    expect(await ifoodShippingCreateOrder(ctx, MERCHANT, INPUT, KEY)).toEqual({ kind: "uncertain", reason: `iFood Shipping answered ${status}` });
  });

  it.each([425, 429, 503])("answers a create answered %s as a retry", async (status) => {
    const { ctx } = context(() => ({ status, body: "" }));

    expect(await ifoodShippingCreateOrder(ctx, MERCHANT, INPUT, KEY)).toEqual({ kind: "retry", reason: `iFood Shipping answered ${status}` });
  });

  it("sends a 10-digit landline as its area code and 8 digits", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: JSON.stringify({ id: ORDER }) }));

    await ifoodShippingCreateOrder(ctx, MERCHANT, { ...INPUT, customer: { ...INPUT.customer, phone: "1187654321" } }, KEY);

    expect(JSON.parse(calls()[0]?.body ?? "").customer.phone).toEqual({ countryCode: "55", areaCode: "11", number: "87654321", type: "CUSTOMER" });
  });

  it("cuts an item name to iFood's 50 characters, never refuses it", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: JSON.stringify({ id: ORDER }) }));
    const items = [{ ...INPUT.items[0]!, name: "x".repeat(60) }];

    await ifoodShippingCreateOrder(ctx, MERCHANT, { ...INPUT, items }, KEY);

    expect(JSON.parse(calls()[0]?.body ?? "").items[0].name).toHaveLength(50);
  });

  it("answers a 2xx without an id as uncertain, never as created", async () => {
    const { ctx } = context(() => ({ status: 202, body: "{}" }));

    expect(await ifoodShippingCreateOrder(ctx, MERCHANT, INPUT, KEY)).toEqual({
      kind: "uncertain",
      reason: "iFood Shipping took the order without an id",
    });
  });

  it("drops a tracking link that is not https", async () => {
    const { ctx } = context(() => ({ status: 202, body: JSON.stringify({ id: ORDER, trackingUrl: "javascript:alert(1)" }) }));

    expect(await ifoodShippingCreateOrder(ctx, MERCHANT, INPUT, KEY)).toEqual({ kind: "created", id: ORDER, trackingUrl: null });
  });

  it("does not send a lost token grant's call: a grant that never answered is a plain retry", async () => {
    const http = scriptedHttp(() => Promise.reject(new Error("grant timeout")));
    const ctx: AdapterCallContext = {
      http: http.http,
      credentials: { clientId: "delivery-app", clientSecret: "secret", webhookSecret: null },
      environment: "PRODUCTION",
      tokens: new Map(),
      now: NOW,
    };

    expect(await ifoodShippingCreateOrder(ctx, MERCHANT, INPUT, KEY)).toEqual({ kind: "retry", reason: "iFood token request got no answer" });
    expect(http.requests.every((r) => r.url.endsWith("/oauth/token"))).toBe(true);
  });
});

describe("cancel an order on demand", () => {
  it("reads the order's reasons live", async () => {
    const { ctx, calls } = context(() => ({
      status: 200,
      body: JSON.stringify([
        { cancelCodeId: "817", description: "O cliente cancelou o pedido" },
        { cancelCodeId: "818", description: "Impossível preparar o pedido" },
      ]),
    }));

    expect(await ifoodShippingCancellationReasons(ctx, ORDER)).toEqual({
      kind: "reasons",
      reasons: [
        { code: "817", description: "O cliente cancelou o pedido" },
        { code: "818", description: "Impossível preparar o pedido" },
      ],
    });
    expect(calls()[0]?.url).toBe(`${API}/orders/${ORDER}/cancellationReasons`);
  });

  it("answers 204 (the courier already left with the bag, or it is over) as not cancellable", async () => {
    const { ctx } = context(() => ({ status: 204, body: "" }));

    expect(await ifoodShippingCancellationReasons(ctx, ORDER)).toEqual({ kind: "not-cancellable" });
  });

  describe("an order iFood already cancelled (FUT-6988)", () => {
    // Measured on QA (2026-12-14, PAL-51 row 36): the reasons read of a cancelled order.
    const ALREADY_CANCELLED = JSON.stringify({ code: "400 BAD_REQUEST", message: `Order ${ORDER} is already cancelled` });

    it("answers iFood's measured 400 as already cancelled, with the reasons read the only call", async () => {
      const { ctx, calls } = context(() => ({ status: 400, body: ALREADY_CANCELLED }));

      expect(await ifoodShippingCancellationReasons(ctx, ORDER)).toEqual({ kind: "already-cancelled" });
      expect(calls().map((r) => `${r.method} ${r.url}`)).toEqual([`GET ${API}/orders/${ORDER}/cancellationReasons`]);
    });

    it("matches the message whatever its case or spelling of cancelled", async () => {
      const { ctx } = context(() => ({ status: 400, body: JSON.stringify({ code: "400 BAD_REQUEST", message: "ORDER ALREADY CANCELED" }) }));

      expect(await ifoodShippingCancellationReasons(ctx, ORDER)).toEqual({ kind: "already-cancelled" });
    });

    it("keeps a 400 with another message a refusal (a bad body, FUT-6943's case)", async () => {
      const body = JSON.stringify({ code: "400 BAD_REQUEST", message: "Unmarshal type error: expected=string, got=number, field=cancellationCode" });
      const { ctx } = context(() => ({ status: 400, body }));

      expect(await ifoodShippingCancellationReasons(ctx, ORDER)).toEqual({ kind: "unavailable", status: 400, code: "UNKNOWN", transient: false });
    });

    it("reads a reworded message as any unnamed 400 again, so the host's refusal cap applies", async () => {
      const { ctx } = context(() => ({ status: 400, body: JSON.stringify({ code: "400 BAD_REQUEST", message: `Order ${ORDER} has been cancelled` }) }));

      expect(await ifoodShippingCancellationReasons(ctx, ORDER)).toEqual({ kind: "unavailable", status: 400, code: "UNKNOWN", transient: false });
    });

    it("keeps a named code its own answer", async () => {
      const { ctx } = context(() => ({ status: 400, body: errorBody("OrderNotFound") }));

      expect(await ifoodShippingCancellationReasons(ctx, ORDER)).toEqual({ kind: "unavailable", status: 400, code: "OrderNotFound", transient: false });
    });

    it("reads the message only on a 400: any other status is read as before", async () => {
      const { ctx } = context(() => ({ status: 404, body: ALREADY_CANCELLED }));

      expect(await ifoodShippingCancellationReasons(ctx, ORDER)).toEqual({ kind: "refused", status: 404, message: "iFood Shipping answered 404 UNKNOWN" });
    });

    it("names it on the reasons read only: the cancel answered so stays a refusal", async () => {
      const { ctx } = context(() => ({ status: 400, body: ALREADY_CANCELLED }));

      expect(await ifoodShippingCancel(ctx, ORDER, { code: "817", reason: "Cliente desistiu" }, KEY)).toEqual({
        kind: "unavailable",
        status: 400,
        code: "UNKNOWN",
        transient: false,
      });
    });
  });

  it("posts the code as the string iFood lists and the reason text with the caller's key", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    expect(await ifoodShippingCancel(ctx, ORDER, { code: "817", reason: "Cliente desistiu" }, "pedido-123:cancel")).toEqual({ kind: "requested" });
    expect(calls()[0]?.url).toBe(`${API}/orders/${ORDER}/cancel`);
    expect(calls()[0]?.headers["Idempotency-Key"]).toBe("pedido-123:cancel");
    expect(JSON.parse(calls()[0]?.body ?? "")).toEqual({ reason: "Cliente desistiu", cancellationCode: "817" });
  });

  it("sends a numeric-looking code as a string, which iFood takes (a number is refused with 400, as measured)", async () => {
    // FUT-6943, measured on iFood's test merchant (2026-12-14): `cancellationCode: 802` answered
    // 400 "Unmarshal type error: expected=string, got=number, field=cancellationCode"; `"802"` answered 202.
    const { ctx, calls } = context((request) => {
      const body: unknown = JSON.parse(request.body ?? "{}");
      const code = typeof body === "object" && body !== null ? (body as { cancellationCode?: unknown }).cancellationCode : undefined;
      return typeof code === "string"
        ? { status: 202, body: "" }
        : { status: 400, body: errorBody("BadRequest") };
    });

    expect(await ifoodShippingCancel(ctx, ORDER, { code: "802", reason: "Cliente desistiu" }, KEY)).toEqual({ kind: "requested" });
    const sent: unknown = JSON.parse(calls()[0]?.body ?? "");
    expect(sent).toEqual({ reason: "Cliente desistiu", cancellationCode: "802" });
    expect(typeof (sent as { cancellationCode: unknown }).cancellationCode).toBe("string");
  });

  it("refuses a code that is not one of iFood's numbers before calling it", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    expect(await ifoodShippingCancel(ctx, ORDER, { code: "abc", reason: "x" }, KEY)).toEqual({ kind: "invalid", reason: "CANCELLATION_CODE" });
    expect(calls()).toEqual([]);
  });

  it("answers a lost cancel as uncertain", async () => {
    const { ctx } = context(() => Promise.reject(new Error("timeout")));

    expect(await ifoodShippingCancel(ctx, ORDER, { code: "817", reason: "x" }, KEY)).toEqual({ kind: "uncertain", reason: LOST });
  });

  it("refuses an empty reason before calling iFood: it is required", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    expect(await ifoodShippingCancel(ctx, ORDER, { code: "817", reason: "  " }, KEY)).toEqual({ kind: "invalid", reason: "CANCELLATION_REASON" });
    expect(calls()).toEqual([]);
  });
});

describe("read an order Shipping made, to match it on the call key (FUT-6962)", () => {
  const ORDER_API = "https://merchant-api.ifood.com.br/order/v1.0/orders";
  const posOrder = (overrides: Record<string, unknown> = {}) => ({
    ...ifoodDocumentedOrder(),
    id: ORDER,
    salesChannel: "POS",
    additionalInfo: { metadata: { callKey: "run-7:1", other: 3 } },
    ...overrides,
  });

  it("answers the raw metadata, the key in it, each item's id and externalCode, and the sales channel", async () => {
    const { ctx, calls } = context(() => ({ status: 200, body: JSON.stringify(posOrder()) }));

    expect(await ifoodShippingOrderDetails(ctx, ORDER)).toEqual({
      kind: "order",
      order: {
        id: ORDER,
        metadata: { callKey: "run-7:1", other: 3 },
        callKey: "run-7:1",
        items: [
          { id: "item-1", externalCode: "PIZZA-G" },
          { id: "item-2", externalCode: "REFRI-LATA" },
        ],
        salesChannel: "POS",
        pickupCode: null,
      },
    });
    expect(calls()[0]?.url).toBe(`${ORDER_API}/${ORDER}`);
    expect(calls()[0]?.method).toBe("GET");
    expect(calls()[0]?.headers.Authorization).toBe("Bearer tok");
  });

  it("reads the key out of metadata served as a JSON string, and keeps the string raw", async () => {
    const metadata = JSON.stringify({ callKey: "run-7:1" });
    const { ctx } = context(() => ({ status: 200, body: JSON.stringify(posOrder({ additionalInfo: { metadata } })) }));

    expect(await ifoodShippingOrderDetails(ctx, ORDER)).toMatchObject({ kind: "order", order: { metadata, callKey: "run-7:1" } });
  });

  it("answers nulls for an order with no metadata, no channel and items without codes: it is not ours", async () => {
    const { ctx } = context(() => ({ status: 200, body: JSON.stringify({ id: ORDER, items: [{ name: "x" }] }) }));

    expect(await ifoodShippingOrderDetails(ctx, ORDER)).toEqual({
      kind: "order",
      order: { id: ORDER, metadata: null, callKey: null, items: [{ id: null, externalCode: null }], salesChannel: null, pickupCode: null },
    });
  });

  it("answers an order naming another id as refused: it is never matched", async () => {
    const { ctx } = context(() => ({ status: 200, body: JSON.stringify(posOrder({ id: "another-order" })) }));

    expect(await ifoodShippingOrderDetails(ctx, ORDER)).toEqual({ kind: "refused", status: 200, message: `iFood answered order another-order for ${ORDER}` });
  });

  it("answers a 404 (not served yet) as a retry", async () => {
    const { ctx } = context(() => ({ status: 404, body: "not found" }));

    expect(await ifoodShippingOrderDetails(ctx, ORDER)).toEqual({ kind: "retry", reason: "status 404: not found" });
  });

  it("answers a body that is not JSON, and a lost read, as a retry", async () => {
    const garbled = context(() => ({ status: 200, body: "<html>" }));
    expect(await ifoodShippingOrderDetails(garbled.ctx, ORDER)).toMatchObject({ kind: "retry" });

    const lost = context(() => Promise.reject(new Error("socket hang up")));
    expect(await ifoodShippingOrderDetails(lost.ctx, ORDER)).toEqual({ kind: "retry", reason: "socket hang up" });
  });

  it("renews the token once on a 401 and reads the order with the new one", async () => {
    let reads = 0;
    const { ctx, calls, grants } = context(() => (++reads === 1 ? { status: 401, body: "" } : { status: 200, body: JSON.stringify(posOrder()) }));

    expect(await ifoodShippingOrderDetails(ctx, ORDER)).toMatchObject({ kind: "order", order: { callKey: "run-7:1" } });
    expect(calls()).toHaveLength(2);
    expect(grants()).toHaveLength(2);
  });

  it("answers a second 401 as our credentials refused, never a third read", async () => {
    const { ctx, calls } = context(() => ({ status: 401, body: "unauthorized" }));

    expect(await ifoodShippingOrderDetails(ctx, ORDER)).toEqual({ kind: "refused", status: 401, message: "unauthorized", own: true });
    expect(calls()).toHaveLength(2);
  });
});

describe("delivery address", () => {
  const near = { ...INPUT.delivery.address, latitude: -23.5510, longitude: -46.634 };

  it("confirms the original address", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    expect(await ifoodShippingConfirmAddress(ctx, ORDER, KEY)).toEqual({ kind: "requested" });
    expect(calls()[0]?.url).toBe(`${API}/orders/${ORDER}/userConfirmAddress`);
  });

  it("requests a change within 500 m with the documented body", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));
    const original = { latitude: INPUT.delivery.address.latitude, longitude: INPUT.delivery.address.longitude };

    expect(await ifoodShippingRequestAddressChange(ctx, ORDER, near, KEY, original)).toEqual({ kind: "requested" });
    expect(calls()[0]?.url).toBe(`${API}/orders/${ORDER}/deliveryAddressChangeRequest`);
    expect(JSON.parse(calls()[0]?.body ?? "")).toEqual({
      streetNumber: "100",
      streetName: "Avenida Paulista",
      complement: "Apto 4",
      neighborhood: "Bela Vista",
      city: "São Paulo",
      state: "SP",
      country: "BR",
      coordinates: { latitude: -23.551, longitude: -46.634 },
    });
  });

  it("requests a change with no postal code and no street number: both are optional there", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    expect(await ifoodShippingRequestAddressChange(ctx, ORDER, { ...near, postalCode: "", streetNumber: "" }, KEY)).toEqual({ kind: "requested" });
    const body = JSON.parse(calls()[0]?.body ?? "") as Record<string, unknown>;
    expect(body).not.toHaveProperty("postalCode");
    expect(body).not.toHaveProperty("streetNumber");
  });

  it("refuses a change past 500 m of the original before calling iFood", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));
    const original = { latitude: -23.5505, longitude: -46.6333 };

    expect(await ifoodShippingRequestAddressChange(ctx, ORDER, { ...near, latitude: -23.56 }, KEY, original)).toEqual({
      kind: "invalid",
      reason: "ADDRESS_TOO_FAR",
    });
    expect(calls()).toEqual([]);
  });

  it.each([
    [409, "ChangeAddressOperationNotStarted"],
    [409, "ChangeAddressOperationConflict"],
    [400, "MaxDistanceHigherThanAllowed"],
    [400, "RegionMismatch"],
  ])("answers an address answer refused with %s %s as address-change-refused", async (status, code) => {
    const { ctx } = context(() => ({ status, body: errorBody(code) }));

    expect(await ifoodShippingAcceptAddressChange(ctx, ORDER, KEY)).toEqual({ kind: "address-change-refused", status, code });
  });

  it("accepts (200) and denies (202) a change", async () => {
    const { ctx, calls } = context((request) => ({ status: request.url.endsWith("/acceptDeliveryAddressChange") ? 200 : 202, body: "" }));

    expect(await ifoodShippingAcceptAddressChange(ctx, ORDER, KEY)).toEqual({ kind: "requested" });
    expect(await ifoodShippingDenyAddressChange(ctx, ORDER, KEY)).toEqual({ kind: "requested" });
    expect(calls().map((c) => c.url)).toEqual([`${API}/orders/${ORDER}/acceptDeliveryAddressChange`, `${API}/orders/${ORDER}/denyDeliveryAddressChange`]);
  });

  it("answers an order iFood no longer knows (404 OrderNotFound, after 8 h) as a refusal", async () => {
    const { ctx } = context(() => ({ status: 404, body: errorBody("OrderNotFound") }));

    expect(await ifoodShippingDenyAddressChange(ctx, ORDER, KEY)).toEqual({ kind: "refused", status: 404, message: "iFood Shipping answered 404 OrderNotFound" });
  });
});

describe("tracking and the safe-delivery score", () => {
  it("reads the tracking body", async () => {
    const { ctx, calls } = context(() => ({
      status: 200,
      body: JSON.stringify({
        latitude: -23.5505,
        longitude: -46.6333,
        expectedDelivery: "2026-12-04T12:30:00Z",
        pickupEtaStart: -300,
        deliveryEtaEnd: 900,
        trackDate: "2026-12-04T12:10:00Z",
      }),
    }));

    expect(await ifoodShippingTracking(ctx, ORDER)).toEqual({
      kind: "tracking",
      tracking: {
        latitude: -23.5505,
        longitude: -46.6333,
        pickupEtaAt: new Date("2026-12-04T12:05:00Z"),
        deliveryEtaAt: new Date("2026-12-04T12:30:00Z"),
        trackedAt: new Date("2026-12-04T12:10:00Z"),
      },
    });
    expect(calls()[0]?.url).toBe(`${API}/orders/${ORDER}/tracking`);
  });

  it("answers 404 before a courier is assigned as not yet", async () => {
    const { ctx } = context(() => ({ status: 404, body: "" }));

    expect(await ifoodShippingTracking(ctx, ORDER)).toEqual({ kind: "notYet" });
  });

  it("reads the score and its rules", async () => {
    const rules = {
      customer_address_change_requested: false,
      customer_address_confirmed: true,
      customer_phone_is_fixed: false,
      customer_phone_valid: true,
      merchant_address_change_approved: false,
      merchant_address_change_denied: false,
    };
    const { ctx, calls } = context(() => ({ status: 200, body: JSON.stringify({ rules, score: "VERY_HIGH" }) }));

    expect(await ifoodShippingSafeDelivery(ctx, ORDER)).toEqual({ kind: "score", score: "VERY_HIGH", rules });
    expect(calls()[0]?.url).toBe(`${API}/orders/${ORDER}/safeDelivery`);
  });

  it("answers 400 OrderWithoutSafeDelivery as no score", async () => {
    const { ctx } = context(() => ({ status: 400, body: errorBody("OrderWithoutSafeDelivery") }));

    expect(await ifoodShippingSafeDelivery(ctx, ORDER)).toEqual({ kind: "none" });
  });
});

describe("the token (Shipping homologation: renew 5 minutes before it expires)", () => {
  it("renews a cached token inside the last 5 minutes and keeps one outside them", async () => {
    const { ctx, grants } = context(() => ({ status: 200, body: JSON.stringify(QUOTE_BODY) }));
    ctx.tokens.set("IFOOD:PRODUCTION:delivery-app", { token: "old", expiresAt: NOW.getTime() + IFOOD_SHIPPING_TOKEN_REFRESH_AHEAD_MS + 1 });
    await ifoodShippingQuoteForOrder(ctx, ORDER);
    expect(grants()).toHaveLength(0);

    ctx.tokens.set("IFOOD:PRODUCTION:delivery-app", { token: "old", expiresAt: NOW.getTime() + IFOOD_SHIPPING_TOKEN_REFRESH_AHEAD_MS });
    await ifoodShippingQuoteForOrder(ctx, ORDER);
    expect(grants()).toHaveLength(1);
  });

  it("renews once on a 401 and answers a second 401 as a retry", async () => {
    const { ctx, grants } = context(() => ({ status: 401, body: "" }));

    expect(await ifoodShippingQuoteForOrder(ctx, ORDER)).toEqual({ kind: "retry", reason: "iFood refused the token" });
    expect(grants()).toHaveLength(2);
  });
});

describe("backoff (2x with jitter, at most 5 attempts)", () => {
  it.each([
    [1, 0],
    [2, 1000],
    [3, 2000],
    [4, 4000],
    [5, 8000],
  ])("waits before attempt %s from %s ms, plus under a second of jitter", (attempt, base) => {
    expect(ifoodShippingRetryDelayMs(attempt, () => 0)).toBe(base);
    expect(ifoodShippingRetryDelayMs(attempt, () => 0.999)).toBe(attempt === 1 ? 0 : base + 999);
  });

  it("stops after the fifth attempt", () => {
    expect(ifoodShippingRetryDelayMs(6, () => 0)).toBeNull();
  });
});

describe("events", () => {
  const event = (fullCode: string, extra: Record<string, unknown> = {}) => ({
    id: "ev-1",
    code: "X",
    fullCode,
    orderId: ORDER,
    merchantId: MERCHANT,
    salesChannel: "POS",
    createdAt: "2026-12-04T12:01:00Z",
    ...extra,
  });

  it.each([
    "REQUEST_DRIVER",
    "REQUEST_DRIVER_SUCCESS",
    "REQUEST_DRIVER_FAILED",
    "DELIVERY_IN_TRANSIT",
    "DELIVERY_CONCLUDED",
    "DELIVERY_CANCELLED",
    "DELIVERY_CANCELLATION_REQUESTED",
    "DELIVERY_CANCELLATION_REQUEST_ACCEPTED",
    "DELIVERY_CANCELLATION_REQUEST_REJECTED",
    "CANCELLATION_REQUESTED",
    "CANCELLED",
    "DELIVERY_ADDRESS_CHANGE_USER_CONFIRMED",
    "DELIVERY_ADDRESS_CHANGE_ACCEPTED",
    "DELIVERY_DROP_CODE_REQUESTED",
  ])("reads %s with its order, channel and time", (fullCode) => {
    expect(readIfoodShippingEvent(event(fullCode))).toEqual({
      type: fullCode,
      eventId: "ev-1",
      orderId: ORDER,
      salesChannel: "POS",
      at: new Date("2026-12-04T12:01:00Z"),
    });
  });

  it("never carries the drop code a DELIVERY_DROP_CODE_REQUESTED holds", () => {
    expect(JSON.stringify(readIfoodShippingEvent(event("DELIVERY_DROP_CODE_REQUESTED", { metadata: { CODE: "4321" } })))).not.toContain("4321");
  });

  it("reads the address of a change request", () => {
    const address = {
      streetName: "Rua das Flores",
      streetNumber: "200",
      neighborhood: "Centro",
      city: "São Paulo",
      state: "SP",
      country: "BR",
      coordinates: { latitude: -23.551, longitude: -46.634 },
    };

    expect(readIfoodShippingEvent(event("DELIVERY_ADDRESS_CHANGE_REQUESTED", { metadata: { address } }))).toMatchObject({
      type: "DELIVERY_ADDRESS_CHANGE_REQUESTED",
      address: { streetName: "Rua das Flores", streetNumber: "200", city: "São Paulo", latitude: -23.551, longitude: -46.634 },
    });
  });

  it("reads a failed cancel's reason code", () => {
    const failed = event("CANCELLATION_REQUEST_FAILED", { metadata: { CANCELLATION_REQUEST_FAILED_REASON: "ACCOUNT_IS_NOT_LINKED_TO_THE_STORE" } });

    expect(readIfoodShippingEvent(failed)).toMatchObject({ type: "CANCELLATION_REQUEST_FAILED", reason: "ACCOUNT_IS_NOT_LINKED_TO_THE_STORE" });
    expect(readIfoodShippingEvent(event("CANCELLATION_REQUEST_FAILED"))).toMatchObject({ reason: null });
  });

  it("reads a denial's action (region-mismatch)", () => {
    expect(readIfoodShippingEvent(event("DELIVERY_ADDRESS_CHANGE_DENIED", { metadata: { action: "region-mismatch" } }))).toMatchObject({
      type: "DELIVERY_ADDRESS_CHANGE_DENIED",
      action: "region-mismatch",
    });
  });

  it("reads the courier family through the courier reader", () => {
    const read = readIfoodShippingEvent(event("ASSIGN_DRIVER", { metadata: { workerName: "Zé", workerVehicleType: "MOTORCYCLE" } }));

    expect(read).toMatchObject({ type: "COURIER", courier: { step: "ASSIGNED", courier: { name: "Zé", vehicle: "MOTORCYCLE" } } });
  });

  it("reads the on-platform channel as it comes", () => {
    expect(readIfoodShippingEvent(event("REQUEST_DRIVER_SUCCESS", { salesChannel: "IFOOD" }))).toMatchObject({ salesChannel: "IFOOD" });
  });

  it("answers null for an event that is not Shipping's, or has no order", () => {
    expect(readIfoodShippingEvent(event("PLACED"))).toBeNull();
    expect(readIfoodShippingEvent({ ...event("REQUEST_DRIVER_SUCCESS"), orderId: undefined })).toBeNull();
  });
});
