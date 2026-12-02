import { describe, expect, it } from "vitest";

import { createHarness, deliverIfood, scriptedHttp } from "../../__tests__/harness";
import type { NormalizedMarketplaceOrder, NormalizedOrderLine } from "../../core/types";
import { IFOOD_ADAPTER_COPY_EN_US } from "../en-US";
import { normalizeIfoodEvent } from "../normalize";
import { IFOOD_MERCHANT, ifoodOrderWithOptions, ifoodPlacedById } from "./fixtures";

/**
 * FUT-5803: an iFood order lands with its complementos, its payment, its
 * fees, its buyer's document and its eat-in type, and its lines add up to the
 * receipt. Replayed with the order shape iFood's order-details guide
 * documents ("Detalhes do pedido", developer portal);
 * invented values, no real data.
 */

const OPTIONS = { missingStreetNumber: IFOOD_ADAPTER_COPY_EN_US.missingStreetNumber };

type Order = ReturnType<typeof ifoodOrderWithOptions>;

/** The order the engine makes of `order`, carried on a PLACED. */
function normalized(order: Record<string, unknown> = ifoodOrderWithOptions()): NormalizedMarketplaceOrder {
  const event = normalizeIfoodEvent({ ...ifoodPlacedById(), order }, OPTIONS);
  if (!event?.order) throw new Error("the order did not normalize");
  return event.order;
}

/** A line's price as the receipt reads it: the item, plus every option it carries. */
function lineTotal(line: NormalizedOrderLine): number {
  return line.unitPriceCents * line.quantity + (line.options ?? []).reduce((sum, option) => sum + option.totalCents, 0);
}

/** The documented order with one top-level field removed. */
function without(key: string): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...ifoodOrderWithOptions() };
  delete copy[key];
  return copy;
}

/** The order with its payment replaced. */
function paidWith(payments: Record<string, unknown>): Order {
  return { ...ifoodOrderWithOptions(), payments } as Order;
}

describe("iFood complementos (FUT-5803)", () => {
  it("[O1] carries each option with its name, group, quantity, unit price and total", () => {
    const [pizza, refri] = normalized().lines;

    expect(pizza).toMatchObject({ externalSku: "PIZZA-G", name: "Pizza grande", quantity: 1, unitPriceCents: 4500 });
    expect(pizza?.options).toEqual([
      { externalCode: "BORDA-CAT", name: "Borda recheada", groupName: "Borda", quantity: 1, unitPriceCents: 800, totalCents: 800 },
      { externalCode: "ADD-BACON", name: "Bacon extra", groupName: "Adicionais", quantity: 2, unitPriceCents: 200, totalCents: 400 },
      // A free option is still the kitchen's to read.
      { externalCode: "SEM-CEBOLA", name: "Sem cebola", groupName: "Retirar", quantity: 1, unitPriceCents: 0, totalCents: 0 },
    ]);
    // A line with no option carries none, as on every adapter that states none.
    expect(refri).toEqual({ externalSku: "REFRI-LATA", name: "Refrigerante lata", quantity: 2, unitPriceCents: 600, note: null });
  });

  it("[O2] prices each line with its options: the lines add up to the subtotal and the receipt", () => {
    const order = normalized();

    expect(order.lines.map(lineTotal)).toEqual([5700, 1200]);
    expect(order.lines.reduce((sum, line) => sum + lineTotal(line), 0)).toBe(order.subtotalCents);
    expect((order.subtotalCents ?? 0) + (order.deliveryFeeCents ?? 0)).toBe(order.totalCents);
  });

  it("[O3] falls back to the line sum WITH the options when iFood states no total", () => {
    expect(normalized(without("total")).totalCents).toBe(6900);
  });

  it("[O4] splits an option's stated price that does not divide by its count, keeping the count and the money", () => {
    const order = ifoodOrderWithOptions();
    const pizza = order.items[0]!;
    pizza.options = [{ ...pizza.options![0]!, quantity: 3, unitPrice: 3, price: 10 }];
    pizza.optionsPrice = 10;
    pizza.totalPrice = 55;

    const [line] = normalized(order).lines;

    // R$ 10.00 over 3: 2 × 3.33 + 1 × 3.34, still 3 × Borda for the kitchen.
    expect(line?.options).toEqual([
      { externalCode: "BORDA-CAT", name: "Borda recheada", groupName: "Borda", quantity: 2, unitPriceCents: 333, totalCents: 666 },
      { externalCode: "BORDA-CAT", name: "Borda recheada", groupName: "Borda", quantity: 1, unitPriceCents: 334, totalCents: 334 },
    ]);
    for (const option of line?.options ?? []) expect(option.unitPriceCents * option.quantity).toBe(option.totalCents);
    expect(lineTotal(line!)).toBe(5500);
  });

  it("[O4b] re-derives the unit when the stated price divides by the count", () => {
    const order = ifoodOrderWithOptions();
    const pizza = order.items[0]!;
    pizza.options = [{ ...pizza.options![0]!, quantity: 2, unitPrice: null as unknown as number, price: 10 }];
    pizza.optionsPrice = 10;
    pizza.totalPrice = 55;

    expect(normalized(order).lines[0]?.options).toEqual([
      { externalCode: "BORDA-CAT", name: "Borda recheada", groupName: "Borda", quantity: 2, unitPriceCents: 500, totalCents: 1000 },
    ]);
  });

  it("[O6] prices a line of two items with their options, and the lines still add up to the receipt", () => {
    const order = ifoodOrderWithOptions();
    const pizza = order.items[0]!;
    // Two pizzas, each with a Borda: iFood's `price` and option `price` are for the whole line.
    pizza.quantity = 2;
    pizza.price = 90;
    pizza.options = [{ ...pizza.options![0]!, quantity: 2, unitPrice: 8, price: 16 }];
    pizza.optionsPrice = 16;
    pizza.totalPrice = 106;
    order.total = { subTotal: 118, deliveryFee: 5, benefits: 0, additionalFees: 0, orderAmount: 123 };

    const normalizedOrder = normalized(order);
    const [line] = normalizedOrder.lines;

    expect(line).toMatchObject({ externalSku: "PIZZA-G", quantity: 2, unitPriceCents: 4500 });
    expect(line?.options).toEqual([
      { externalCode: "BORDA-CAT", name: "Borda recheada", groupName: "Borda", quantity: 2, unitPriceCents: 800, totalCents: 1600 },
    ]);
    expect(normalizedOrder.lines.map(lineTotal)).toEqual([10600, 1200]);
    expect(normalizedOrder.lines.reduce((sum, l) => sum + lineTotal(l), 0)).toBe(normalizedOrder.subtotalCents);
    expect((normalizedOrder.subtotalCents ?? 0) + (normalizedOrder.deliveryFeeCents ?? 0)).toBe(normalizedOrder.totalCents);
  });

  it("[O5] hands the options to the host's order with the resolved lines", async () => {
    const h = createHarness({ http: scriptedHttp(() => ({ status: 200, body: "{}" })), dedupeQueue: true });
    await h.connect("IFOOD");
    h.patchIntegration({ externalMerchantId: IFOOD_MERCHANT });

    expect(await deliverIfood(h, { ...ifoodPlacedById(), order: ifoodOrderWithOptions() })).toMatchObject({ kind: "ingested" });

    const [pizza, refri] = h.created[0]!.lines;
    expect(pizza?.options?.map((option) => option.name)).toEqual(["Borda recheada", "Bacon extra", "Sem cebola"]);
    expect(refri && "options" in refri).toBe(false);
  });
});

describe("iFood payment (FUT-5803)", () => {
  it("[P1] reads an online-paid card order: method, brand, prepaid, value", () => {
    expect(normalized().payments).toEqual({
      prepaidCents: 7400,
      pendingCents: 0,
      methods: [{ method: "CREDIT", statedMethod: "CREDIT", prepaid: true, valueCents: 7400, cardBrand: "MASTERCARD", changeForCents: null }],
    });
  });

  it("[P2] reads a cash order to collect at the door, with the change it asks for", () => {
    const order = normalized(
      paidWith({ prepaid: 0, pending: 74, methods: [{ value: 74, currency: "BRL", method: "CASH", type: "OFFLINE", prepaid: false, cash: { changeFor: 100 } }] }),
    );

    expect(order.payments).toEqual({
      prepaidCents: 0,
      pendingCents: 7400,
      methods: [{ method: "CASH", statedMethod: "CASH", prepaid: false, valueCents: 7400, cardBrand: null, changeForCents: 10000 }],
    });
  });

  it("[P3] reads a card charged at the door as not prepaid, and an unknown method as OTHER with iFood's word", () => {
    const order = normalized(
      paidWith({
        prepaid: 20,
        pending: 54,
        methods: [
          { value: 54, method: "DEBIT", type: "OFFLINE", card: { brand: "ELO" } },
          { value: 20, method: "GIFT_CARD", type: "ONLINE" },
        ],
      }),
    );

    expect(order.payments?.methods).toEqual([
      { method: "DEBIT", statedMethod: "DEBIT", prepaid: false, valueCents: 5400, cardBrand: "ELO", changeForCents: null },
      { method: "OTHER", statedMethod: "GIFT_CARD", prepaid: true, valueCents: 2000, cardBrand: null, changeForCents: null },
    ]);
  });

  it("[P4] the payment adds up to the receipt", () => {
    const order = normalized();

    expect(order.payments?.methods.reduce((sum, method) => sum + method.valueCents, 0)).toBe(order.totalCents);
    expect((order.payments?.prepaidCents ?? 0) + (order.payments?.pendingCents ?? 0)).toBe(order.totalCents);
  });

  it("[P5] leaves the payment absent when iFood states none", () => {
    expect(normalized(without("payments"))).not.toHaveProperty("payments");
  });
});

describe("iFood additional fees (FUT-5803)", () => {
  it("[F1] reads each additional fee, and the receipt adds up with it", () => {
    const order = normalized({
      ...ifoodOrderWithOptions(),
      additionalFees: [{ type: "SMALL_ORDER_FEE", value: 2.99, description: "Taxa de pedido mínimo", liabilities: [{ name: "IFOOD", percentage: 100 }] }],
      total: { subTotal: 69, deliveryFee: 5, benefits: 0, additionalFees: 2.99, orderAmount: 76.99 },
      payments: { prepaid: 76.99, pending: 0, methods: [{ value: 76.99, method: "PIX", type: "ONLINE" }] },
    });

    expect(order.additionalFees).toEqual([{ kind: "SMALL_ORDER_FEE", cents: 299, name: "Taxa de pedido mínimo" }]);
    const fees = (order.additionalFees ?? []).reduce((sum, fee) => sum + fee.cents, 0);
    expect(order.lines.reduce((sum, line) => sum + lineTotal(line), 0) + (order.deliveryFeeCents ?? 0) + fees).toBe(order.totalCents);
    expect(order.payments?.methods[0]).toMatchObject({ method: "PIX", prepaid: true, valueCents: 7699 });
  });

  it("[F2] leaves the fees absent when iFood states none", () => {
    expect(normalized()).not.toHaveProperty("additionalFees");
  });
});

describe("iFood buyer and order type (FUT-5803)", () => {
  it("[B1] reads the buyer's CPF for the invoice, digits only, and the phone's localizer", () => {
    const base = ifoodOrderWithOptions();
    const order = normalized({ ...base, customer: { ...base.customer, documentNumber: "123.456.789-09" } });

    expect(order.buyer).toEqual({
      externalId: "cust-5803",
      name: "Cliente Complementos",
      phone: "0800 000 0000",
      document: "12345678909",
      phoneLocalizer: "87654321",
    });
  });

  it("[B2] reads a CNPJ stated as customer.document", () => {
    const base = ifoodOrderWithOptions();
    const order = normalized({ ...base, customer: { ...base.customer, document: "12.345.678/0001-95" } });

    expect(order.buyer.document).toBe("12345678000195");
  });

  it("[B4] reads a document stated as a number, its lost leading zeros restored", () => {
    const base = ifoodOrderWithOptions();
    const cpf = normalized({ ...base, customer: { ...base.customer, documentNumber: 1234567890 } });
    const cnpj = normalized({ ...base, customer: { ...base.customer, documentNumber: 2345678000195 } });

    expect(cpf.buyer.document).toBe("01234567890");
    expect(cnpj.buyer.document).toBe("02345678000195");
  });

  it("[B3] states no document when iFood states none", () => {
    expect(normalized().buyer).not.toHaveProperty("document");
  });

  it("[T1] reads an INDOOR order (a table inside the store) with no delivery and no address", () => {
    const order = normalized({ ...without("delivery"), orderType: "INDOOR", indoor: { mode: "DEFAULT", table: "12", deliveryDateTime: "2026-11-27T18:30:00.000Z" } });

    expect(order).toMatchObject({ orderType: "INDOOR", deliveredBy: null, deliveryAddress: null });
  });

  it("[T2] reads a DINE_IN order", () => {
    const order = normalized({ ...without("delivery"), orderType: "DINE_IN", dineIn: { deliveryDateTime: "2026-11-27T18:30:00.000Z" } });

    expect(order).toMatchObject({ orderType: "DINE_IN", deliveredBy: null, deliveryAddress: null });
  });
});
