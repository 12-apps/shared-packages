import type { MarketplaceHttpResponse } from "../../core/adapter";
import { answer } from "./open-platform";

/**
 * 99Food orders, as the `data` of an `orderNew` and of the order detail.
 *
 * NOT recorded: no real order has been seen yet. Each one is an example of
 * 99Food's docs (the order detail's page and the promotions' page), with its
 * amounts, codes and shape kept, and the people, phones, places and ids made
 * up. A case that needs a value the example lacks passes it as a patch.
 */

type Fields = Readonly<Record<string, unknown>>;

/** 19 digits, above 2^53, as `parseJsonSafeIntegers` answers them. */
export const ORDER_ID = "5764607801871631353";
const SHOP_ID = "shop-1";

const address = {
  uid: "369436393561824111",
  name: "Ana Teste",
  first_name: "Ana",
  last_name: "Teste",
  cpf: 1234567890,
  calling_code: "+55",
  phone: "00000000001",
  city: "Cidade Modelo",
  country_code: "BR",
  poi_address: "Rua do Exemplo, 100 - Bairro Modelo",
  house_number: "",
  state: "GO",
  district: "Bairro Modelo",
  street_name: "Rua do Exemplo",
  street_number: "100",
  postal_code: "00000-010",
  complement: "",
  reference: "",
  poi_display_name: "Never this text",
  virtual_phone_number: "00000000002",
  locator: "00000003",
};

/** `data`: the example's `order_info` with `patch` over it. A patched `order_id` names both ids. */
function dataOf(info: Fields, patch: Fields) {
  const order = { order_id: ORDER_ID, status: 100, order_index: 1, remark: "", shop: { app_shop_id: SHOP_ID }, ...info, ...patch };
  return { order_id: order.order_id, order_info: order };
}

const promotion = (promo_type: number, promo_discount: number, shop_subside_price: number) => ({ promo_type, promo_discount, shop_subside_price });

/** The detail page's "Order Delivered by the Store Couriers": cash, a tip, and a discount each side pays a part of. */
export const storeDelivery = (patch: Fields = {}) =>
  dataOf(
    {
      pay_type: 2,
      pay_method: 2,
      pay_channel: 153,
      delivery_type: 2,
      fulfillment_mode: 0,
      expected_arrived_eta: 1691378685,
      create_time: 1691376586,
      pickup_code: "0001",
      handover_code: "0002",
      price: {
        order_price: 5720000,
        items_discount: 2540000,
        real_price: 4680700,
        real_pay_price: 3180700,
        store_charged_delivery_price: 700,
        delivery_price: 700,
        delivery_discount: 0,
        others_fees: { small_order_price: 0, total_tip_money: 100000, service_price: 0, coupon_discount: 1040000 },
        refund_price: 0,
        customer_need_paying_money: 3280700,
      },
      receive_address: address,
      order_items: [
        {
          item_id: 0,
          mdu_id: "MDU-1",
          app_item_id: "39923",
          name: "Combo 99Food",
          total_price: 5720000,
          sku_price: 4830000,
          amount: 1,
          remark: "",
          sub_item_list: [
            { app_item_id: "35607", name: "4 99Food Helados", total_price: 890000, sku_price: 890000, amount: 1, app_content_id: "10234", sub_item_list: [] },
          ],
          real_price: 4680000,
        },
      ],
      promotions: [promotion(2, 1040000, 1040000), promotion(11, 1500000, 0)],
    },
    patch,
  );

/** What 99Food sends of the buyer on a delivery of its own. */
const hidden = {
  uid: 0,
  name: "privacy protection",
  first_name: "privacy protection",
  last_name: "",
  calling_code: "+55",
  phone: "000***0004",
  city: "Cidade Modelo",
  poi_address: "privacy protection",
  house_number: "privacy protection",
  poi_display_name: "privacy protection",
};

/** The detail page's "Order Delivered by the 99Food": cash, no total and no delivery fee stated. */
export const platformDelivery = (patch: Fields = {}) =>
  dataOf(
    {
      pay_type: 2,
      pay_method: 2,
      pay_channel: 153,
      delivery_type: 1,
      fulfillment_mode: 0,
      expected_arrived_eta: 1691596047,
      create_time: 1691593833,
      logistics_cost: 400,
      price: { order_price: 4590000, items_discount: 2756500, delivery_discount: 0, refund_price: 0, shop_paid_money: 0 },
      receive_address: hidden,
      order_items: [
        {
          app_item_id: "37836",
          name: "Combo SUPER",
          total_price: 4590000,
          sku_price: 4590000,
          amount: 1,
          remark: "",
          sub_item_list: [{ app_item_id: "34927", name: "PAN", total_price: 0, sku_price: 0, amount: 1, sub_item_list: [] }],
        },
      ],
      promotions: [promotion(2, 688500, 0), promotion(2, 918000, 0), promotion(11, 1150000, 0)],
    },
    patch,
  );

/** The promotions page's `orderNew`: a free delivery (type 3) listed beside the discounts on the items. */
export const platformPromotions = (patch: Fields = {}) =>
  platformDelivery({
    order_index: 28,
    price: { order_price: 5460000, items_discount: 2488000, delivery_discount: 400000, shop_paid_money: 0, refund_price: 0 },
    order_items: [{ app_item_id: "Test_item_ID", name: "Test_main_dish", total_price: 5460000, sku_price: 5460000, amount: 1, remark: "", sub_item_list: [] }],
    promotions: [promotion(2, 168000, 0), promotion(2, 1470000, 1470000), promotion(3, 400000, 0), promotion(11, 850000, 0)],
    ...patch,
  });

/** The detail page's "Self Pickup Order": paid by card online, an item with no `app_item_id`, no address. */
export const pickup = (patch: Fields = {}) =>
  dataOf(
    {
      order_index: 2,
      pay_type: 1,
      pay_method: 1,
      pay_channel: 150,
      delivery_type: 0,
      fulfillment_mode: 1,
      expected_arrived_eta: 0,
      create_time: 1786867045,
      takeaway_code: "0005",
      price: { order_price: 1000, real_price: 1000, real_pay_price: 1000, delivery_price: 0, shop_paid_money: 0, refund_price: 0, store_charged_delivery_price: 0 },
      receive_address: { uid: "369436449314000111", name: "Bia Teste", first_name: "Bia", last_name: "Teste", cpf: 12345678900, virtual_phone_number: "00000006", locator: "" },
      order_items: [{ mdu_id: "MDU-2", app_item_id: "", name: "defaultItemWhenShopCreated", total_price: 1000, sku_price: 500, amount: 2, remark: "", sub_item_list: [] }],
    },
    patch,
  );

/** The detail's answer holding `data`, its long ids written as the integers 99Food sends. */
export const orderAnswer = (data: unknown): MarketplaceHttpResponse => answer(0, "ok", JSON.stringify(data).replace(/"(\d{17,19})"/g, "$1"));
