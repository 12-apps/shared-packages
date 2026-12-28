import { describe, expect, it, vi } from "vitest";

import { normalizedLineTotalCents, type NormalizedMarketplaceOrder } from "../../core/types";
import { createNinetyNineFoodAdapter } from "..";
import { NINETY_NINE_FOOD_ADAPTER_COPY_EN_US } from "../en-US";
import { normalizeNinetyNineFoodOrder } from "../normalize";
import { ORDER_ID, pickup, platformDelivery, platformPromotions, storeDelivery } from "./order-bodies";

const read = (data: unknown) => normalizeNinetyNineFoodOrder(data, { missingStreetNumber: "s/n" });
function must(data: unknown): NormalizedMarketplaceOrder {
  const order = read(data);
  if (!order) throw new Error("no order");
  return order;
}
const sum = (parts: readonly { cents: number }[] | undefined) => (parts ?? []).reduce((total, part) => total + part.cents, 0);
/** One object of the store delivery's example. */
const part = (key: string) => (storeDelivery().order_info as Record<string, unknown>)[key] as Record<string, unknown>;
/** One item over the store delivery's own fields. */
const withItem = (item: Record<string, unknown>) => must(storeDelivery({ order_items: [item] })).lines[0];
const withPrice = (price: Record<string, unknown>) => storeDelivery({ price: { ...part("price"), ...price } });
const withAddress = (fields: Record<string, unknown>) =>
  must(storeDelivery({ receive_address: { ...part("receive_address"), ...fields } }));

describe("each example of the docs, whole", () => {
  it("a store delivery in cash", () => {
    expect(must(storeDelivery({ change_for: 3300000 }))).toEqual({
      provider: "NINETY_NINE_FOOD",
      externalOrderId: ORDER_ID,
      externalDisplayId: "1",
      externalMerchantId: "shop-1",
      buyer: { externalId: "369436393561824111", name: "Ana Teste", phone: "00000000001", document: "01234567890" },
      lines: [
        {
          externalSku: "39923",
          name: "Combo 99Food",
          quantity: 1,
          unitPriceCents: 4830000,
          note: null,
          options: [{ externalCode: "35607", name: "4 99Food Helados", groupName: null, quantity: 1, unitPriceCents: 890000, totalCents: 890000 }],
        },
      ],
      totalCents: 3280700,
      refundedCents: 0,
      subtotalCents: 5720000,
      deliveryFeeCents: 700,
      additionalFees: [{ kind: "TOTAL_TIP_MONEY", cents: 100000 }],
      discounts: [
        { cents: 1040000, sponsor: "MERCHANT" },
        { cents: 1500000, sponsor: "MARKETPLACE" },
      ],
      commissionCents: null,
      deliveryDueAt: new Date("2023-08-07T03:24:45.000Z"),
      placedAt: new Date("2023-08-07T02:49:46.000Z"),
      orderType: "DELIVERY",
      deliveredBy: "MERCHANT",
      needCutlery: null,
      note: null,
      locator: "00000003",
      handoverCode: null,
      deliveryAddress: {
        street: "Rua do Exemplo",
        number: "100",
        neighborhood: "Bairro Modelo",
        complement: null,
        reference: null,
        postalCode: "00000010",
        city: "Cidade Modelo",
        state: "GO",
      },
      payments: {
        prepaidCents: 0,
        pendingCents: 3280700,
        methods: [{ method: "CASH", statedMethod: "Cash", prepaid: false, valueCents: 3280700, cardBrand: null, changeForCents: 3300000 }],
      },
    });
  });

  it("a 99Food delivery: its cash already paid, its buyer hidden", () => {
    expect(must(platformDelivery({ change_for: 5000000 }))).toMatchObject({
      buyer: { externalId: null, name: null, phone: null },
      totalCents: 1833500,
      deliveryFeeCents: null,
      orderType: "DELIVERY",
      deliveredBy: "MARKETPLACE",
      deliveryAddress: null,
      payments: { prepaidCents: 1833500, pendingCents: 0, methods: [{ method: "CASH", prepaid: true, changeForCents: null }] },
    });
  });

  it("a pickup paid by card online", () => {
    const order = must(pickup());
    expect(order).toMatchObject({
      buyer: { name: "Bia Teste", phone: "00000006", document: "12345678900" },
      lines: [{ externalSku: "defaultItemWhenShopCreated", quantity: 2, unitPriceCents: 500 }],
      totalCents: 1000,
      deliveryDueAt: null,
      orderType: "TAKEOUT",
      deliveredBy: null,
      deliveryAddress: null,
      payments: { prepaidCents: 1000, pendingCents: 0, methods: [{ method: "OTHER", statedMethod: "Credit Card/Debit Card", prepaid: true }] },
    });
    // The customer's code is not the one a courier states.
    expect(order.pickupCode).toBeUndefined();
  });
});

describe("money", () => {
  it.each([
    ["a store delivery", storeDelivery()],
    ["a 99Food delivery", platformDelivery()],
    ["a 99Food delivery with a free delivery", platformPromotions()],
    ["a pickup", pickup()],
    ["every fee at once", withPrice({ others_fees: { small_order_price: 5, service_price: 7, meal_top_up_price: 11, total_tip_money: 13 }, customer_need_paying_money: 5720000 - 2540000 + 700 + 36 })],
  ])("[guard] %s adds up: items + delivery + fees - discounts = total", (_name, data) => {
    const order = must(data);
    expect(order.lines.reduce((total, line) => total + normalizedLineTotalCents(line), 0)).toBe(order.subtotalCents);
    expect((order.subtotalCents ?? 0) + (order.deliveryFeeCents ?? 0) + sum(order.additionalFees) - sum(order.discounts)).toBe(order.totalCents);
  });

  it("[guard] splits one coupon between the store and 99Food", () => {
    const coupon = { promo_type: 10, promo_discount: 1000, shop_subside_price: 400 };
    expect(must(storeDelivery({ price: { order_price: 5720000, items_discount: 1000 }, promotions: [coupon] })).discounts).toEqual([
      { cents: 400, sponsor: "MERCHANT" },
      { cents: 600, sponsor: "MARKETPLACE" },
    ]);
  });

  it("[guard] leaves a delivery promotion out of the discounts: the fee is already net of it", () => {
    expect(sum(must(platformPromotions()).discounts)).toBe(2488000);
  });

  it("keeps a discount no promotion explains, with no known payer", () => {
    expect(must(storeDelivery({ promotions: undefined })).discounts).toEqual([{ cents: 2540000, sponsor: "OTHER" }]);
  });

  it("[guard] never reads what the store receives", () => {
    const order = must(withPrice({ customer_need_paying_money: undefined, real_pay_price: undefined }));
    // Items, delivery and tip, less the discounts; not `real_price`, 4680700.
    expect(order.totalCents).toBe(3280700);
    expect(JSON.stringify(order)).not.toContain("4680700");
    expect(JSON.stringify(must(platformDelivery({ logistics_cost: 98765, price: { order_price: 4590000, shop_paid_money: 87654 } })))).not.toMatch(/98765|87654/);
  });

  it("falls back to real_pay_price, and leaves out a tip that total does not hold", () => {
    expect(must(withPrice({ customer_need_paying_money: 0 }))).toMatchObject({ totalCents: 3180700, additionalFees: [] });
  });

  describe("a delivery discount is taken once, off the fee", () => {
    /** Items 5000 and a delivery of 700 that a promotion makes free. */
    const freeDelivery = { order_price: 5000, items_discount: 0, delivery_discount: 700, store_charged_delivery_price: 700 };
    const stated = { ...freeDelivery, delivery_price: 0, real_pay_price: 5000, customer_need_paying_money: 5000 };
    // 77 is in no page of the docs.
    describe.each([3, 12, 20, 30, 77])("promotion type %i", (promo_type) => {
      const promotions = [{ promo_type, promo_discount: 700, shop_subside_price: 0 }];
      it("[guard] on a derived total", () => {
        expect(must(platformDelivery({ price: freeDelivery, promotions }))).toMatchObject({ totalCents: 5000, deliveryFeeCents: 0, discounts: [] });
      });
      it("[guard] on a stated total", () => {
        expect(must(storeDelivery({ price: stated, promotions }))).toMatchObject({ totalCents: 5000, deliveryFeeCents: 0, discounts: [] });
      });
    });

    it.each([3, 12, 20, 30])("[guard] type %i is known by its code, with no items_discount to cut it by", (promo_type) => {
      const price = { ...freeDelivery, items_discount: undefined };
      const promotions = [{ promo_type, promo_discount: 700, shop_subside_price: 0 }];
      expect(must(platformDelivery({ price, promotions }))).toMatchObject({ totalCents: 5000, discounts: [] });
    });

    it("[guard] keeps the item discounts whole and cuts the type nobody listed, wherever it comes", () => {
      const promotions = [
        { promo_type: 77, promo_discount: 700, shop_subside_price: 700 },
        { promo_type: 10, promo_discount: 1000, shop_subside_price: 400 },
      ];
      expect(must(platformDelivery({ price: { ...freeDelivery, items_discount: 1000 }, promotions }))).toMatchObject({
        totalCents: 4000,
        discounts: [
          { cents: 400, sponsor: "MERCHANT" },
          { cents: 600, sponsor: "MARKETPLACE" },
        ],
      });
    });

    it("keeps an unlisted type that items_discount does hold, or that nothing states", () => {
      const promotions = [{ promo_type: 77, promo_discount: 700, shop_subside_price: 0 }];
      for (const items_discount of [700, undefined]) {
        expect(must(platformDelivery({ price: { ...freeDelivery, items_discount }, promotions }))).toMatchObject({
          totalCents: 4300,
          discounts: [{ cents: 700, sponsor: "MARKETPLACE" }],
        });
      }
    });
  });

  describe("listed discounts that pass items_discount", () => {
    const store = { promo_type: 10, promo_discount: 1000, shop_subside_price: 1000 };
    const platform = { promo_type: 11, promo_discount: 1000, shop_subside_price: 0 };
    const discountsOf = (items_discount: number, promotions: unknown[]) =>
      must(platformDelivery({ price: { order_price: 5000, items_discount }, promotions })).discounts;

    it.each([
      ["either could have paid it all", 1000, [store, platform], [{ cents: 1000, sponsor: "OTHER" }]],
      ["each surely paid a part", 1500, [store, platform], [{ cents: 500, sponsor: "MERCHANT" }, { cents: 500, sponsor: "MARKETPLACE" }, { cents: 500, sponsor: "OTHER" }]],
      ["one payer paid both", 1500, [store, { ...store, promo_type: 2 }], [{ cents: 1500, sponsor: "MERCHANT" }]],
      ["a listed one fits, one nobody listed does not", 1400, [platform, { ...store, promo_type: 77 }], [{ cents: 1000, sponsor: "MARKETPLACE" }, { cents: 400, sponsor: "OTHER" }]],
      ["nothing was taken off the items", 0, [store, platform], []],
    ])("[guard] the order they come in decides nothing: %s", (_name, stated, promotions, expected) => {
      expect(discountsOf(stated, promotions)).toEqual(expected);
      expect(discountsOf(stated, [...promotions].reverse())).toEqual(expected);
    });

    it("[guard] one coupon cut below its whole names only the payer it is sure of", () => {
      expect(discountsOf(500, [{ promo_type: 10, promo_discount: 1000, shop_subside_price: 400 }])).toEqual([
        { cents: 100, sponsor: "MARKETPLACE" },
        { cents: 400, sponsor: "OTHER" },
      ]);
    });
  });

  describe("a stated total of 0", () => {
    const zero = { customer_need_paying_money: 0, real_pay_price: 0 };

    it("[guard] is a total of 0: a store delivery in cash asks the buyer for nothing", () => {
      expect(must(withPrice(zero))).toMatchObject({ totalCents: 0, payments: { prepaidCents: 0, pendingCents: 0, methods: [{ method: "CASH", valueCents: 0 }] } });
      expect(must(pickup({ price: { order_price: 1000, real_pay_price: 0 } })).totalCents).toBe(0);
    });

    it("[guard] is unstated on a 99Food delivery, whose price has no total", () => {
      expect(must(platformDelivery({ price: { order_price: 4590000, items_discount: 2756500, delivery_discount: 0, ...zero } })).totalCents).toBe(1833500);
    });

    it("[guard] is a total of 0 on a 99Food delivery of the legacy price, which does state one", () => {
      expect(must(platformDelivery({ price: { order_price: 1000, delivery_price: 0, real_price: 1000, real_pay_price: 0 }, promotions: [] })).totalCents).toBe(0);
    });
  });

  it("takes the delivery's promotions off its original price when only that is stated", () => {
    expect(must(platformDelivery({ price: { order_price: 4590000, store_charged_delivery_price: 900, delivery_discount: 400 } }))).toMatchObject({
      deliveryFeeCents: 500,
      totalCents: 4590000 - 2756500 + 500,
    });
  });
});

describe("payment", () => {
  const paid = (patch: Record<string, unknown>) => must(storeDelivery(patch)).payments;

  it("[guard] reads pay_channel, never pay_type", () => {
    expect(paid({ pay_type: 1, pay_channel: 153 })?.pendingCents).toBe(3280700);
    expect(paid({ pay_type: 2, pay_channel: 150 })).toMatchObject({ prepaidCents: 3280700, pendingCents: 0 });
  });

  it.each([
    [212, "PIX", true],
    [280, "PIX", true],
    [190, "DIGITAL_WALLET", true],
    [258, "MEAL_VOUCHER", true],
    [154, "OTHER", false],
    [262, "CREDIT", false],
    [263, "DEBIT", false],
    [264, "MEAL_VOUCHER", false],
  ])("channel %i is %s, prepaid %s", (pay_channel, method, prepaid) => {
    expect(paid({ pay_channel })?.methods).toMatchObject([{ method, prepaid }]);
  });

  it("[guard] an unknown channel is logged with its code alone, and is not paid unless 99Food delivers", () => {
    const warn = vi.fn();
    const adapter = createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_EN_US, logger: { warn } });
    const payments = (data: unknown) => adapter.normalize({ type: "orderNew", app_shop_id: "shop-1", data })?.order?.payments;
    for (const [data, total] of [[storeDelivery({ pay_channel: 777 }), 3280700], [pickup({ pay_channel: 777 }), 1000]] as const) {
      expect(payments(data)).toMatchObject({ prepaidCents: 0, pendingCents: total, methods: [{ method: "OTHER", statedMethod: "777", prepaid: false }] });
    }
    expect(payments(platformDelivery({ pay_channel: 777 }))).toMatchObject({ prepaidCents: 1833500, pendingCents: 0, methods: [{ method: "OTHER", statedMethod: "777", prepaid: true }] });
    expect(warn.mock.calls).toEqual(Array(3).fill(["99Food pay_channel 777 is not a known one: the order reads as not paid, unless 99Food delivers it"]));
  });

  it.each([153, 154, 150, 777, undefined])("[guard] a 99Food delivery is already paid, with no change, by channel %s", (pay_channel) => {
    expect(must(platformDelivery({ pay_channel, change_for: 5000000 })).payments).toMatchObject({
      prepaidCents: 1833500,
      pendingCents: 0,
      methods: [{ prepaid: true, valueCents: 1833500, changeForCents: null }],
    });
  });

  it("names no method when a 99Food delivery states no channel", () => {
    expect(must(platformDelivery({ pay_channel: undefined })).payments?.methods).toMatchObject([{ method: "OTHER", statedMethod: null }]);
  });

  describe("the total and the cash to collect are two values", () => {
    /** 5000 of items on a store delivery, and what 99Food says the customer needs to pay. */
    const owing = (customer_need_paying_money: number | undefined, patch: Record<string, unknown> = {}, price: Record<string, unknown> = {}) =>
      must(storeDelivery({ change_for: 10000, promotions: [], price: { order_price: 5000, items_discount: 0, real_pay_price: 5000, customer_need_paying_money, ...price }, ...patch }));
    const cash = { method: "CASH", statedMethod: "Cash", cardBrand: null };
    const elsewhere = { method: "OTHER", statedMethod: null, prepaid: true, cardBrand: null, changeForCents: null };

    it("[guard] 5000 with 0 to pay: nothing to collect, and no change", () => {
      const order = owing(0);
      expect(order.totalCents).toBe(5000);
      expect(order.payments).toEqual({ prepaidCents: 5000, pendingCents: 0, methods: [{ ...cash, prepaid: true, valueCents: 5000, changeForCents: null }] });
    });

    it("[guard] 5000 with 1000 to pay: only the 1000 is collected, and the parts add up to the total", () => {
      const order = owing(1000);
      expect(order.totalCents).toBe(5000);
      expect(order.payments).toEqual({
        prepaidCents: 4000,
        pendingCents: 1000,
        methods: [
          { ...cash, prepaid: false, valueCents: 1000, changeForCents: 10000 },
          { ...elsewhere, valueCents: 4000 },
        ],
      });
    });

    it("[guard] collects the total when the amount to pay is not stated", () => {
      expect(owing(undefined)).toMatchObject({ totalCents: 5000, payments: { prepaidCents: 0, pendingCents: 5000, methods: [{ prepaid: false, valueCents: 5000, changeForCents: 10000 }] } });
    });

    it("[guard] a tip that only the cash holds is in the total and is collected", () => {
      const order = owing(5300, {}, { others_fees: { total_tip_money: 300 } });
      expect(order).toMatchObject({ totalCents: 5300, additionalFees: [{ kind: "TOTAL_TIP_MONEY", cents: 300 }], payments: { prepaidCents: 0, pendingCents: 5300 } });
    });

    it("[guard] with no real_pay_price the amount to pay is the total, and a 0 is not", () => {
      expect(owing(5000, {}, { real_pay_price: undefined, order_price: 4000 })).toMatchObject({ totalCents: 5000, payments: { prepaidCents: 0, pendingCents: 5000 } });
      expect(owing(0, {}, { real_pay_price: undefined })).toMatchObject({ totalCents: 5000, payments: { prepaidCents: 5000, pendingCents: 0 } });
    });

    it.each([154, 262, 263, 264, 777])("[guard] is cash's rule only: channel %i with 0 stated still collects the total", (pay_channel) => {
      expect(owing(0, { pay_channel })).toMatchObject({ totalCents: 5000, payments: { prepaidCents: 0, pendingCents: 5000, methods: [{ prepaid: false, valueCents: 5000 }] } });
    });

    it("an order paid online keeps its total, all prepaid", () => {
      expect(owing(0, { pay_channel: 150 })).toMatchObject({ totalCents: 5000, payments: { prepaidCents: 5000, pendingCents: 0 } });
    });
  });

  it("states no payment when an order the store delivers names no channel", () => {
    expect(paid({ pay_channel: undefined })).toBeUndefined();
  });
});

describe("who hands it over", () => {
  it.each([
    [{ delivery_type: 2, fulfillment_mode: 0 }, "DELIVERY", "MERCHANT"],
    [{ delivery_type: 1, fulfillment_mode: 0 }, "DELIVERY", "MARKETPLACE"],
    [{ delivery_type: 0, fulfillment_mode: 1 }, "TAKEOUT", null],
    [{ delivery_type: 0, fulfillment_mode: undefined }, "TAKEOUT", null],
    [{ delivery_type: undefined, fulfillment_mode: 0 }, "DELIVERY", null],
    [{ delivery_type: undefined, fulfillment_mode: undefined }, null, null],
  ])("[guard] %j is %s by %s", (patch, orderType, deliveredBy) => {
    expect(must(storeDelivery(patch))).toMatchObject({ orderType, deliveredBy });
  });
});

describe("items", () => {
  it("[guard] an option's count is the whole line's, at every depth", () => {
    const line = withItem({
      app_item_id: "A",
      name: "Kit",
      sku_price: 1000,
      amount: 2,
      sub_item_list: [{ app_item_id: "B", name: "Side", sku_price: 300, amount: 3, sub_item_list: [{ app_item_id: "", name: "Sauce", sku_price: 50, amount: 1 }] }],
    });
    expect(line?.options).toMatchObject([
      { externalCode: "B", quantity: 6, totalCents: 1800 },
      { externalCode: null, quantity: 6, totalCents: 300 },
    ]);
    expect(normalizedLineTotalCents(line!)).toBe(4100);
  });

  it("reads the note as a text or as a list", () => {
    expect(withItem({ name: "X", remark: " sem cebola " })?.note).toBe("sem cebola");
    expect(withItem({ name: "X", remark: ["sem cebola", "", "bem passado"] })?.note).toBe("sem cebola · bem passado");
    expect(withItem({ name: "X", remark: [] })?.note).toBeNull();
  });

  it("[guard] a weighed item carries its weight in the note, before the buyer's words", () => {
    const weighed = { name: "Queijo", sales_type: "Weight", weight: "350", weight_unit: "Gram", sku_price: 2100 };
    expect(withItem({ ...weighed, remark: "fatiado" })).toMatchObject({ quantity: 1, unitPriceCents: 2100, note: "350 g · fatiado" });
    expect(withItem(weighed)?.note).toBe("350 g");
    // As the docs' own bodies write it.
    expect(withItem({ ...weighed, sales_type: "weight", weight: 500, weight_unit: "gram" })?.note).toBe("500 g");
    expect(withItem({ ...weighed, weight: undefined })?.note).toBeNull();
    expect(withItem({ ...weighed, sales_type: "Unit" })?.note).toBeNull();
  });

  it("[guard] never keys a line on mdu_id while the item has a name", () => {
    expect(withItem({ app_item_id: "", name: "Bolo", mdu_id: "M" })?.externalSku).toBe("Bolo");
    expect(withItem({ app_item_id: "", mdu_id: "M" })?.externalSku).toBe("M");
  });
});

describe("the buyer and the door", () => {
  it("[guard] builds the address from its parts, never from poi_display_name", () => {
    expect(JSON.stringify(must(storeDelivery()))).not.toContain("Never this text");
    expect(withAddress({ street_name: "" }).deliveryAddress).toBeNull();
    expect(withAddress({ street_number: "" }).deliveryAddress?.number).toBe("s/n");
    expect(withAddress({ street_number: "", house_number: "12" }).deliveryAddress?.number).toBe("12");
  });

  it("[guard] shows no masked text, and only the first name when the last is hidden", () => {
    expect(withAddress({ last_name: "privacy protection", name: "Ana privacy protection" }).buyer.name).toBe("Ana");
    expect(withAddress({ district: "privacy protection", complement: "Privacy Protection" }).deliveryAddress).toMatchObject({ neighborhood: "", complement: null });
  });
});

describe("a body that is not what the docs say", () => {
  it("[guard] a missing field is null, never a throw", () => {
    expect(must({ order_info: { order_id: ORDER_ID, order_items: [{ name: "X" }] } })).toEqual({
      provider: "NINETY_NINE_FOOD",
      externalOrderId: ORDER_ID,
      externalDisplayId: null,
      externalMerchantId: null,
      buyer: { externalId: null, name: null, phone: null },
      lines: [{ externalSku: "X", name: "X", quantity: 1, unitPriceCents: 0, note: null }],
      totalCents: 0,
      refundedCents: null,
      subtotalCents: null,
      deliveryFeeCents: null,
      additionalFees: [],
      commissionCents: null,
      deliveryDueAt: null,
      placedAt: expect.any(Date),
      orderType: null,
      deliveredBy: null,
      needCutlery: null,
      note: null,
      locator: null,
      handoverCode: null,
      deliveryAddress: null,
    });
  });

  it("reads an amount that is negative, a fraction or a text as unstated", () => {
    for (const order_price of [-1, 1.5, "10", null]) expect(must(storeDelivery({ price: { order_price } })).subtotalCents).toBeNull();
  });

  it.each([null, "text", {}, { order_id: ORDER_ID }, { order_id: ORDER_ID, order_info: { order_items: "none" } }, { order_info: { order_items: [{ name: "X" }] } }])(
    "is no order: %j",
    (data) => expect(read(data)).toBeNull(),
  );
});
