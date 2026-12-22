import { describe, expect, it } from "vitest";

import type { NormalizedMarketplaceOrder } from "../../core/types";
import { ninetyNineFoodFetchOrder } from "../fetch-order";
import { normalizeNinetyNineFoodOrder } from "../normalize";
import { NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR } from "../pt-BR";
import { normalizeNinetyNineFoodEvent } from "../webhook";
import { NOW, openPlatform, store, tokenAnswer } from "./open-platform";
import { ORDER_ID, orderAnswer, pickup, platformDelivery, storeDelivery } from "./order-bodies";

/**
 * FUT-7728: the order's note, the cutlery, the locator, the hand-over code and the hidden name.
 * The bodies are the docs' examples (`./order-bodies`): no real one was recorded.
 */

const OPTIONS = NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR;

function must(data: unknown): NormalizedMarketplaceOrder {
  const order = normalizeNinetyNineFoodOrder(data, OPTIONS);
  if (!order) throw new Error("no order");
  return order;
}

const addressOf = (example: typeof storeDelivery) => (example().order_info as Record<string, unknown>).receive_address as Record<string, unknown>;

/** An example with `fields` over its `receive_address`. */
function withAddress(example: typeof storeDelivery, fields: Record<string, unknown>) {
  return example({ receive_address: { ...addressOf(example), ...fields } });
}

describe("cutlery", () => {
  it.each([true, false])("[guard] a stated %s is handed over as it is", (need_cutlery) => {
    for (const example of [storeDelivery, platformDelivery, pickup]) expect(must(example({ need_cutlery })).needCutlery).toBe(need_cutlery);
  });

  it.each([undefined, null, "", "true", 0, 1])("[guard] %j is not an answer: null, never a no", (need_cutlery) => {
    expect(must(storeDelivery({ need_cutlery })).needCutlery).toBeNull();
  });
});

describe("the note on the whole order", () => {
  it.each([
    [" sem cebola, pão à parte ", "sem cebola, pão à parte"],
    [["sem cebola", " ", "bem passado"], "sem cebola · bem passado"],
  ])("[guard] %j is the order's note, and no line's", (remark, note) => {
    for (const example of [storeDelivery, platformDelivery, pickup]) {
      const order = must(example({ remark }));
      expect(order.note).toBe(note);
      expect(order.lines).toEqual(must(example()).lines);
    }
  });

  it.each([undefined, null, "", "  ", [], ["", " "], [null, {}], {}])("[guard] %j is no note", (remark) => {
    expect(must(storeDelivery({ remark })).note).toBeNull();
  });

  it("[guard] a line's note stays on its line", () => {
    const order = must(storeDelivery({ remark: "", order_items: [{ app_item_id: "A", name: "A", amount: 1, sku_price: 100, remark: "fatiado" }] }));
    expect(order.note).toBeNull();
    expect(order.lines[0]?.note).toBe("fatiado");
  });
});

describe("99Food's mark in a remark", () => {
  /** The same `remark` on the order and on its one line. */
  function notesOf(remark: unknown) {
    const order = must(storeDelivery({ remark, order_items: [{ app_item_id: "A", name: "A", amount: 1, sku_price: 100, remark }] }));
    return { order: order.note, line: order.lines[0]?.note };
  }

  it.each([
    "privacy protection",
    " Privacy\u00a0 PROTECTION. ",
    "(privacy protection)",
    "privacy protection, PrivacyProtection",
    ["privacy protection"],
    ["Privacy Protection", " "],
    "sem sal, privacy privacy protection protection",
  ])("[guard] %j alone is no note, on the order or on a line", (remark) => {
    expect(notesOf(remark)).toEqual({ order: null, line: null });
  });

  it.each([
    ["sem cebola privacy protection", "sem cebola"],
    ["sem cebola. PRIVACY  PROTECTION", "sem cebola."],
    ["Privacy\tProtection - sem cebola!", "- sem cebola!"],
    ["sem sal, privacyprotection, sem cebola", "sem sal,  , sem cebola"],
    ["sem sal - (Privacy Protection) sem cebola", "sem sal - ( ) sem cebola"],
    ["sem privacy protection privacy protection cebola", "sem     cebola"],
    ["sem sal\nprivacy protection\nsem cebola", "sem sal\n \nsem cebola"],
    ["sem sal privacy protection\ncebola extra", "sem sal  \ncebola extra"],
    ["privacy protection .5 kg", ".5 kg"],
    ["privacy protection -18 graus", "-18 graus"],
    ["privacy protection 2", "2"],
    ["privacy protection 🌶️", "🌶️"],
    ["🇧🇷 privacy protection", "🇧🇷"],
    ["- 1/2 sem cebola (alergia) privacy protection", "- 1/2 sem cebola (alergia)"],
    [["sem sal", "Privacy Protection", "sem cebola; privacy protection"], "sem sal · sem cebola;"],
  ])("[guard] beside a real note, %j, only the mark goes, on the order and on a line", (remark, note) => {
    expect(notesOf(remark)).toEqual({ order: note, line: note });
  });

  /** Long enough that a read slower than linear outlasts the test's own limit. */
  const LONG = 100_000;
  it.each([
    ["spaces", `sem sal privacy protection${" ".repeat(LONG)}`, "sem sal"],
    ["spaces inside the mark", `sem sal privacy${" ".repeat(LONG)}protection`, "sem sal"],
    ["dots", `privacy protection${".".repeat(LONG)}`, null],
    ["dots before a word", `privacy protection${".".repeat(LONG)}sem sal`, `${".".repeat(LONG)}sem sal`],
    ["half marks", `privacy protection ${"privacy ".repeat(LONG)}`, "privacy ".repeat(LONG).trim()],
    ["marks nested in marks", `${"privacy ".repeat(LONG)}${"protection ".repeat(LONG)}`, null],
  ])("[guard] a very long remark of %s is read whole", (_name, remark, note) => {
    // `===`, not `toEqual`: a diff of texts this long would hide which case failed.
    const read = notesOf(remark);
    expect(read.order === note && read.line === note).toBe(true);
  });

  it("[guard] a weighed line keeps its weight when its remark is the mark alone", () => {
    const item = { app_item_id: "A", name: "A", amount: 1, sku_price: 100, sales_type: "Weight", weight: 350, remark: "privacy protection" };
    expect(must(storeDelivery({ order_items: [item] })).lines[0]?.note).toBe("350 g");
  });

  it.each(["política de privacidade - ok ...", "privacy, please", "data protection"])("[guard] a note without it, %j, is untouched", (remark) => {
    expect(notesOf(remark)).toEqual({ order: remark, line: remark });
  });
});

describe("the locator", () => {
  it("[guard] is the store's courier's, its leading zeros kept", () => {
    expect(must(storeDelivery()).locator).toBe("00000003");
  });

  it.each([undefined, null, 7, "1"])("[guard] with a delivery_type of %j nobody says who carries the order: the locator is kept", (delivery_type) => {
    const order = must(storeDelivery({ delivery_type }));
    expect(order.deliveredBy).toBeNull();
    expect(order.locator).toBe("00000003");
  });

  it.each([undefined, null, "", "  ", "privacy protection"])("[guard] %j is no locator", (locator) => {
    expect(must(withAddress(storeDelivery, { locator })).locator).toBeNull();
  });

  it("[guard] an order the store's courier does not carry has none, even when 99Food sends one", () => {
    expect(must(withAddress(platformDelivery, { locator: "00000003" })).locator).toBeNull();
    expect(must(withAddress(pickup, { locator: "00000003" })).locator).toBeNull();
  });
});

describe("the hand-over code", () => {
  it("[guard] of a 99Food delivery is flagged not for display, and is no code for the store to check", () => {
    const order = must(platformDelivery({ handover_code: "0002" }));
    expect(order.handoverCode).toEqual({ code: "0002", display: false });
    expect(order.pickupCode).toBeUndefined();
  });

  it("[guard] is null when 99Food sends none, and on an order 99Food does not carry", () => {
    expect(must(platformDelivery()).handoverCode).toBeNull();
    expect(must(platformDelivery({ handover_code: "" })).handoverCode).toBeNull();
    // The store delivery's example does carry a `handover_code`.
    expect(must(storeDelivery()).handoverCode).toBeNull();
    expect(must(pickup({ handover_code: "0002" })).handoverCode).toBeNull();
  });

  it.each([undefined, null, 7, "1"])("[guard] is null with a delivery_type of %j: nobody says 99Food carries the order", (delivery_type) => {
    const order = must(platformDelivery({ delivery_type, handover_code: "0002" }));
    expect(order.deliveredBy).toBeNull();
    expect(order.handoverCode).toBeNull();
  });
});

describe("the hidden name", () => {
  const MARKS = ["privacy protection", "Privacy Protection", "PRIVACY  PROTECTION", " privacy\tprotection ", "privacy\u00a0protection", "PrivacyProtection"];

  it.each(MARKS)("[guard] a last name marked %j leaves the first name alone", (last_name) => {
    for (const name of ["Ana Teste", `Ana ${last_name}`, last_name]) {
      expect(must(withAddress(storeDelivery, { last_name, name })).buyer.name).toBe("Ana");
    }
  });

  it.each(MARKS)("[guard] with no first name either, marked %j, there is no name, and never the full one", (mark) => {
    for (const first_name of [undefined, "", mark]) {
      expect(must(withAddress(storeDelivery, { last_name: mark, first_name })).buyer.name).toBeNull();
    }
  });

  it("[guard] a last name that is blank or missing is not a hidden one: the full name stays", () => {
    for (const last_name of [undefined, "", "  "]) {
      expect(must(withAddress(storeDelivery, { last_name, first_name: "", name: "Ana Teste" })).buyer.name).toBe("Ana Teste");
    }
  });

  it.each(MARKS)("[guard] the mark %j is in no field of the order, whichever field carries it", (mark) => {
    const address = addressOf(storeDelivery);
    for (const text of [mark, `Rua ${mark}`]) {
      const masked = Object.fromEntries(Object.keys(address).map((key) => [key, text]));
      for (const example of [storeDelivery, platformDelivery, pickup]) {
        const written = JSON.stringify(must(example({ receive_address: masked, handover_code: text })));
        expect(written).not.toMatch(/privacy|protection/iu);
      }
      // One hidden part at a time, on an address that is otherwise whole.
      for (const key of Object.keys(address)) {
        expect(JSON.stringify(must(withAddress(storeDelivery, { [key]: text })))).not.toMatch(/privacy|protection/iu);
      }
    }
  });
});

describe("the subsidy split", () => {
  // Every type the docs list on the items or the order, and one in no page of theirs.
  it.each([1, 2, 4, 10, 11, 34, 100, 101, 77, undefined])("[guard] is read from the amounts, whatever promo_type is: %s", (promo_type) => {
    const discountsOf = (shop_subside_price: number) =>
      must(storeDelivery({ price: { order_price: 5000, items_discount: 1000 }, promotions: [{ promo_type, promo_discount: 1000, shop_subside_price }] })).discounts;
    expect(discountsOf(400)).toEqual([{ cents: 400, sponsor: "MERCHANT" }, { cents: 600, sponsor: "MARKETPLACE" }]);
    expect(discountsOf(1000)).toEqual([{ cents: 1000, sponsor: "MERCHANT" }]);
    expect(discountsOf(0)).toEqual([{ cents: 1000, sponsor: "MARKETPLACE" }]);
  });
});

describe("both ways in", () => {
  it.each([
    ["a store delivery", storeDelivery({ need_cutlery: true }), { needCutlery: true, locator: "00000003", handoverCode: null }],
    ["a 99Food delivery", platformDelivery({ need_cutlery: false, handover_code: "0002" }), { needCutlery: false, locator: null, handoverCode: { code: "0002", display: false } }],
  ])("[guard] the webhook and the order detail hand over the same: %s", async (_name, data, expected) => {
    const event = normalizeNinetyNineFoodEvent({ type: "orderNew", app_shop_id: "shop-1", data }, OPTIONS);
    expect(event?.order).toMatchObject(expected);
    const platform = openPlatform({ get: [tokenAnswer("t1", NOW + 3_600_000)], other: [orderAnswer(data)] });
    const fetched = await ninetyNineFoodFetchOrder(store(platform.http).at(0), { externalOrderId: ORDER_ID }, OPTIONS);
    expect(fetched).toMatchObject({ kind: "order", order: expected });
  });
});
