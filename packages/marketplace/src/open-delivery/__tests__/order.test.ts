import { describe, expect, it } from "vitest";

import type { AdapterCallContext, MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import { API_BASE, SPEC_MERCHANT_ID, SPEC_ORDER_ID, specDeliveryAddress, specOrder } from "../../99food/__tests__/fixtures";
import { ninetyNineFoodDialect } from "../../99food/outbound";
import { normalizeOpenDeliveryOrderAs } from "../normalize";
import { openDeliveryFetchOrder } from "../orders";
import { tokenKeys } from "../../__tests__/token-keys";

/**
 * Open Delivery's order as the standard writes it (v1.7.1): its reader and its
 * fetch, against the spec's own examples. Moved from the 99Food adapter's
 * tests when that adapter stopped reading it (FUT-7707); Keeta still does.
 */

const PROVIDER = "OPEN_DELIVERY";
const OPTIONS = { missingStreetNumber: "s/n" };

/** A copy of `source` with one key left out. */
function without<T extends object>(source: T, key: keyof T): Partial<T> {
  const copy: Partial<T> = { ...source };
  delete copy[key];
  return copy;
}

const normalizeOrder = (order: unknown) =>
  normalizeOpenDeliveryOrderAs(PROVIDER, order, OPTIONS);

describe("normalizeOpenDeliveryOrderAs (the GET /v1/orders/{orderId} answer)", () => {
  it("[P1] normalizes the spec's order example: gross total, no commission, the options on the ticket", () => {
    const order = normalizeOrder(specOrder());

    expect(order).toEqual({
      provider: PROVIDER,
      externalOrderId: SPEC_ORDER_ID,
      externalDisplayId: "12345",
      externalMerchantId: SPEC_MERCHANT_ID,
      // FUT-5803: the spec's `customer.documentNumber`, for the invoice.
      buyer: { externalId: "d9730653-a8ba-4e85-8dbb-b5697e6ae8d5", name: "John", phone: "11999999999", document: "12345" },
      lines: [
        {
          externalSku: "22",
          name: "Medium - 2 flavors",
          quantity: 1,
          // The item's totalPrice: the figure itemsPrice (50) is built from.
          unitPriceCents: 5000,
          note: "1/2 Pepperoni, 1/2 Mozzarella · Do not put onions.",
        },
      ],
      // total.orderAmount, as stated — never re-derived from the lines.
      totalCents: 3550,
      // Open Delivery's Order states no commission: "did not say", not 0.
      commissionCents: null,
      deliveryDueAt: new Date("2021-05-27T20:45:10.332Z"),
      placedAt: new Date("2021-05-27T19:38:10.332Z"),
      orderType: "DELIVERY",
      deliveredBy: "MERCHANT",
      deliveryAddress: {
        street: "Gomes de Carvalho Street",
        number: "100",
        neighborhood: "Moema",
        complement: "102",
        reference: null,
        postalCode: "20111000",
        city: "São Paulo",
        state: "SP",
      },
    });
  });

  it("reads the address schema's own keys, the ISO state without its country", () => {
    const order = normalizeOrder({ ...specOrder(), delivery: { deliveredBy: "MARKETPLACE", deliveryAddress: specDeliveryAddress } });
    expect(order?.deliveredBy).toBe("MARKETPLACE");
    expect(order?.deliveryAddress).toEqual({
      street: "Plaza Avenue",
      number: "100",
      neighborhood: "Moema",
      complement: "BL 02 AP 31",
      reference: "Yellow House",
      postalCode: "20111000",
      city: "São Paulo",
      state: "SP",
    });
  });

  it("keeps the door of an address with no number, in the host's words for it", () => {
    const order = normalizeOrder({ ...specOrder(), delivery: { deliveryAddress: without(specDeliveryAddress, "number") } });
    expect(order?.deliveryAddress?.number).toBe("s/n");
  });

  it("keeps a line whose externalCode is missing, keyed on the item id: an unmapped line, never a dropped one", () => {
    const [item] = specOrder().items;
    expect(normalizeOrder({ ...specOrder(), items: [without(item!, "externalCode")] })?.lines[0]?.externalSku).toBe(item!.id);
  });

  /** The sum the lines of one order add up to, in cents. */
  const lineSum = (order: ReturnType<typeof normalizeOrder>) =>
    (order?.lines ?? []).reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0);

  it("[B2] splits a total that does not divide so the lines add up to it exactly: 10.00 over 3", () => {
    const order = normalizeOrder({
      ...specOrder(),
      items: [{ id: "a", name: "Soda", externalCode: "S", unit: "UN", quantity: 3, unitPrice: { value: 3.33 }, totalPrice: { value: 10 } }],
    });
    expect(order?.lines).toEqual([
      { externalSku: "S", name: "Soda", quantity: 2, unitPriceCents: 333, note: null },
      { externalSku: "S", name: "Soda", quantity: 1, unitPriceCents: 334, note: null },
    ]);
    expect(lineSum(order)).toBe(1000);
  });

  it("[B2] keeps the item's total for the spec example's shape at qty 2 and 50.01, never unit + options per unit", () => {
    const [item] = specOrder().items;
    const order = normalizeOrder({ ...specOrder(), items: [{ ...item!, quantity: 2, totalPrice: { value: 50.01, currency: "BRL" } }] });
    expect(order?.lines.map((line) => [line.quantity, line.unitPriceCents])).toEqual([
      [1, 2500],
      [1, 2501],
    ]);
    expect(lineSum(order)).toBe(5001);
  });

  it("[B2][N8] with no totalPrice, adds the line's optionsPrice ONCE, for a count and for a weight (ESTIMATED)", () => {
    const order = normalizeOrder({
      ...specOrder(),
      items: [
        { id: "a", name: "Pizza", externalCode: "P", unit: "UN", quantity: 2, unitPrice: { value: 43 }, optionsPrice: { value: 50 } },
        { id: "b", name: "Cheese", externalCode: "C", unit: "KG", quantity: 0.5, unitPrice: { value: 40 }, optionsPrice: { value: 2 } },
      ],
    });
    expect(order?.lines.map((line) => [line.externalSku, line.quantity, line.unitPriceCents])).toEqual([
      ["P", 2, 6800],
      ["C", 1, 2200],
    ]);
  });

  it("prices a whole quantity per unit and a fraction as one line at its total, the weight in the note", () => {
    const order = normalizeOrder({
      ...specOrder(),
      items: [
        { id: "a", name: "Soda", externalCode: "S", unit: "UN", quantity: 3, unitPrice: { value: 5 }, totalPrice: { value: 15 } },
        { id: "b", name: "Cheese", externalCode: "C", unit: "KG", quantity: 0.5, unitPrice: { value: 40 }, totalPrice: { value: 20 } },
      ],
    });
    expect(order?.lines).toEqual([
      { externalSku: "S", name: "Soda", quantity: 3, unitPriceCents: 500, note: null },
      { externalSku: "C", name: "Cheese", quantity: 1, unitPriceCents: 2000, note: "0.5 KG" },
    ]);
  });

  it("reads a take-out with no address, and INDOOR as no order type", () => {
    const takeout = normalizeOrder({
      ...specOrder(),
      type: "TAKEOUT",
      delivery: undefined,
      takeout: { mode: "DEFAULT", takeoutDateTime: "2021-05-27T20:00:00.000Z" },
    });
    expect(takeout).toMatchObject({ orderType: "TAKEOUT", deliveredBy: null, deliveryAddress: null });
    expect(takeout?.deliveryDueAt).toEqual(new Date("2021-05-27T20:00:00.000Z"));
    expect(normalizeOrder({ ...specOrder(), type: "INDOOR" })?.orderType).toBeNull();
  });

  it("falls back to the line sum only when no total is stated, and refuses an order with no line or no id", () => {
    expect(normalizeOrder({ ...specOrder(), total: undefined })?.totalCents).toBe(5000);
    expect(normalizeOrder({ ...specOrder(), items: "not a list" })).toBeNull();
    expect(normalizeOrder({ ...specOrder(), id: undefined })).toBeNull();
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

const TOKEN = { status: 200, body: JSON.stringify({ access_token: "tok", token_type: "bearer", expires_in: 3600 }) };
const read = (ctx: AdapterCallContext, ref: { externalOrderId: string }) =>
  openDeliveryFetchOrder(ctx, ninetyNineFoodDialect(), ref, { normalize: normalizeOrder });

describe("openDeliveryFetchOrder", () => {
  it("fetches an order with a client_credentials token, form-encoded, and keeps the token for the next call", async () => {
    const { ctx, requests } = context((request) =>
      request.url.endsWith("/oauth/token") ? TOKEN : { status: 200, body: JSON.stringify(specOrder()) },
    );
    const first = await read(ctx, { externalOrderId: SPEC_ORDER_ID });
    await read(ctx, { externalOrderId: SPEC_ORDER_ID });

    expect(first).toMatchObject({ kind: "order", order: { externalOrderId: SPEC_ORDER_ID, totalCents: 3550 } });
    expect(requests.map((r) => `${r.method} ${r.url}`)).toEqual([
      `POST ${API_BASE}/oauth/token`,
      `GET ${API_BASE}/v1/orders/${SPEC_ORDER_ID}`,
      `GET ${API_BASE}/v1/orders/${SPEC_ORDER_ID}`,
    ]);
    expect(Object.fromEntries(new URLSearchParams(requests[0]?.body))).toEqual({
      client_id: "app-id",
      client_secret: "app-secret",
      grant_type: "client_credentials",
    });
    expect(requests[1]?.headers.Authorization).toBe("Bearer tok");
  });

  it("answers a fetch: 404 (an expired order) refused, 503 retried, a 401 forgets the token, a throw retried", async () => {
    const answers = [404, 503, 401];
    for (const status of answers) {
      const { ctx } = context((request) => (request.url.endsWith("/oauth/token") ? TOKEN : { status, body: "x" }));
      const result = await read(ctx, { externalOrderId: SPEC_ORDER_ID });
      expect(result.kind).toBe(status === 404 ? "refused" : "retry");
      if (status === 401) expect(tokenKeys(ctx.tokens)).toEqual([]);
    }
    const thrown = context(() => {
      throw new Error("socket hang up");
    });
    expect(await read(thrown.ctx, { externalOrderId: SPEC_ORDER_ID })).toEqual({
      kind: "retry",
      reason: "socket hang up",
    });
  });
});
