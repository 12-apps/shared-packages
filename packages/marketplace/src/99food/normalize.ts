import { firstString, firstTaxId, pick } from "../core/payload-read";
import {
  normalizedLineTotalCents,
  type NormalizedAddress,
  type NormalizedBuyer,
  type NormalizedLineOption,
  type NormalizedMarketplaceOrder,
  type NormalizedOrderLine,
} from "../core/types";
import { readMoney } from "./order-money";
import { readPayments } from "./order-payment";
import { centsAt, codeAt, disclosed, hiddenAt, listAt, momentAt, withoutMark } from "./order-read";

/**
 * The 99Food adapter's order reader (FUT-7707): the `data` of an `orderNew`
 * and of `GET /v1/order/order/detail` alike, `{order_id, order_info}`, parsed
 * with `parseJsonSafeIntegers` (its ids are 64-bit integers).
 *
 * The body is untrusted: a field that is missing, or not what the docs say,
 * is null, never a throw.
 */

/** The provider id 99Food is registered under. Uppercase: the column's CHECK holds that shape. */
export const NINETY_NINE_FOOD_PROVIDER = "NINETY_NINE_FOOD";

export interface NinetyNineFoodOrderOptions {
  /** The host's words for an address with no number. */
  missingStreetNumber: string;
  /** Told of a `pay_channel` 99Food's docs do not list. */
  onUnknownPayChannel?: (payChannel: number) => void;
}

/** A whole, positive count; 1 when absent or nonsense. */
const countAt = (source: unknown): number => centsAt(source, "amount") || 1;

/** How many of an item the order still has: its `amount` less the refunded ones (`submit_refund_amount`), as the docs count it. */
const remainingAt = (item: unknown): number => Math.max(0, countAt(item) - (centsAt(item, "submit_refund_amount") ?? 0));

/** Whether the order in `data` lists items and 99Food refunded all of them. */
export function everyItemRefunded(data: unknown): boolean {
  const items = listAt(pick(data, "order_info"), "order_items");
  return items.length > 0 && items.every((item) => remainingAt(item) === 0);
}

/** A sub-item and the ones inside it. Its `amount` is per unit of what it sits in; a normalized option's is the whole line's. */
function readOptions(parent: unknown, parentCount: number): NormalizedLineOption[] {
  return listAt(parent, "sub_item_list").flatMap((raw) => {
    const quantity = parentCount * countAt(raw);
    const externalCode = firstString(raw, [["app_item_id"]]);
    const unitPriceCents = centsAt(raw, "sku_price") ?? 0;
    const name = firstString(raw, [["name"]]) ?? externalCode;
    const inside = readOptions(raw, quantity);
    if (name === null && unitPriceCents === 0) return inside;
    return [{ externalCode, name: name ?? "", groupName: null, quantity, unitPriceCents, totalCents: unitPriceCents * quantity }, ...inside];
  });
}

/**
 * A weighed item's `weight`, in grams (the only unit the docs have). Its
 * `amount` does not say it. The docs' field table writes `Weight`, their bodies `weight`.
 */
function readWeight(item: unknown): string | null {
  const weight = firstString(item, [["sales_type"]])?.toLowerCase() === "weight" ? firstString(item, [["weight"]]) : null;
  return weight === null ? null : `${weight} g`;
}

/** A `remark`, of an item or of the order: a text in the docs' bodies, a list in their field table. Never with 99Food's mark. */
function readRemark(source: unknown): string[] {
  const texts = listAt(source, "remark").flatMap((entry) => (typeof entry === "string" && entry.trim() !== "" ? [entry.trim()] : []));
  const text = firstString(source, [["remark"]]);
  const said = texts.length > 0 || text === null ? texts : [text];
  return said.map(withoutMark).filter((words) => words !== null);
}

/** What the kitchen reads on a line: the weight, then the item's `remark`. */
function readLineNote(item: unknown): string | null {
  const weight = readWeight(item);
  return [...(weight === null ? [] : [weight]), ...readRemark(item)].join(" · ") || null;
}

/** The buyer's note on the whole order, never a line's. */
const readOrderNote = (order: unknown): string | null => readRemark(order).join(" · ") || null;

/**
 * One item as one line. `app_item_id` is the store's own id for it, and is
 * empty for an item made in 99Food's app: the name then keys the line, which
 * the store maps. (`mdu_id` changes with the options chosen, so it is the last resort.) Nothing for one with none left.
 */
function readLine(item: unknown, quantity: number): NormalizedOrderLine[] {
  const externalSku = firstString(item, [["app_item_id"], ["name"], ["mdu_id"]]);
  if (externalSku === null || quantity === 0) return [];
  const options = readOptions(item, quantity);
  return [
    {
      externalSku,
      name: firstString(item, [["name"]]) ?? externalSku,
      quantity,
      unitPriceCents: centsAt(item, "sku_price") ?? 0,
      note: readLineNote(item),
      ...(options.length > 0 ? { options } : {}),
    },
  ];
}

/**
 * The buyer. A last name 99Food hides leaves the first name alone, and no name
 * when that is missing too: `name` could hold the hidden one. `uid` is 0 when hidden.
 */
function readBuyer(address: unknown): NormalizedBuyer {
  const externalId = disclosed(address, "uid");
  const fullName = hiddenAt(address, "last_name") ? null : disclosed(address, "name");
  const phone = disclosed(address, "phone");
  const document = firstTaxId(address, [["cpf"]]);
  return {
    externalId: externalId === "0" ? null : externalId,
    name: fullName ?? disclosed(address, "first_name"),
    // `317***5359` reaches nobody.
    phone: phone === null || phone.includes("*") ? disclosed(address, "virtual_phone_number") : phone,
    ...(document === null ? {} : { document }),
  };
}

/** The door, from its parts. No street (a pickup, or a buyer 99Food hides) is no address. */
function readAddress(address: unknown, missingStreetNumber: string): NormalizedAddress | null {
  const street = disclosed(address, "street_name");
  if (street === null) return null;
  return {
    street,
    number: disclosed(address, "street_number") ?? disclosed(address, "house_number") ?? missingStreetNumber,
    neighborhood: disclosed(address, "district") ?? "",
    complement: disclosed(address, "complement"),
    reference: disclosed(address, "reference"),
    postalCode: disclosed(address, "postal_code")?.replace(/\D/g, "") || null,
    city: disclosed(address, "city"),
    state: disclosed(address, "state"),
  };
}

type Handover = Pick<NormalizedMarketplaceOrder, "orderType" | "deliveredBy">;

/** Who hands the order over: `delivery_type` (0 pickup, 1 99Food, 2 the store), and `fulfillment_mode` 1, a pickup. */
function readHandover(order: unknown): Handover {
  const deliveryType = codeAt(order, "delivery_type");
  const mode = codeAt(order, "fulfillment_mode");
  if (mode === 1 || deliveryType === 0) return { orderType: "TAKEOUT", deliveredBy: null };
  if (deliveryType === 1) return { orderType: "DELIVERY", deliveredBy: "MARKETPLACE" };
  if (deliveryType === 2) return { orderType: "DELIVERY", deliveredBy: "MERCHANT" };
  return { orderType: mode === 0 ? "DELIVERY" : null, deliveredBy: null };
}

type Codes = Pick<NormalizedMarketplaceOrder, "locator" | "handoverCode">;

/**
 * The codes of a delivery's hand-over. The locator is what the store's own
 * courier types at the door, so an order nobody of the store's carries has
 * none. `handover_code` is for 99Food's courier, and the docs say not to show it.
 */
function readCodes(order: unknown, { orderType, deliveredBy }: Handover): Codes {
  if (orderType === "TAKEOUT") return { locator: null, handoverCode: null };
  if (deliveredBy !== "MARKETPLACE") return { locator: disclosed(pick(order, "receive_address"), "locator"), handoverCode: null };
  const code = disclosed(order, "handover_code");
  return { locator: null, handoverCode: code === null ? null : { code, display: false } };
}

/** `need_cutlery`: only a stated yes or no is an answer. */
function readCutlery(order: unknown): boolean | null {
  const stated = pick(order, "need_cutlery");
  return typeof stated === "boolean" ? stated : null;
}

/** The order in `data`. Null when it names no order id or has no item: there is nothing to ingest. */
export function normalizeNinetyNineFoodOrder(data: unknown, options: NinetyNineFoodOrderOptions): NormalizedMarketplaceOrder | null {
  const order = pick(data, "order_info");
  const externalOrderId = firstString(data, [["order_id"], ["order_info", "order_id"]]);
  const items = listAt(order, "order_items");
  const lines = items.flatMap((item) => readLine(item, remainingAt(item)));
  if (externalOrderId === null || lines.length === 0) return null;

  const address = pick(order, "receive_address");
  const handover = readHandover(order);
  const takeout = handover.orderType === "TAKEOUT";
  const deliveredByPlatform = handover.deliveredBy === "MARKETPLACE";
  // As placed, like the amounts 99Food states: a refund is never taken off the total.
  const lineSumCents = items.flatMap((item) => readLine(item, countAt(item))).reduce((total, line) => total + normalizedLineTotalCents(line), 0);
  const money = readMoney(order, { lineSumCents, deliveredByPlatform });
  const payments = readPayments(order, { totalCents: money.totalCents, deliveredByPlatform }, options.onUnknownPayChannel);
  return {
    provider: NINETY_NINE_FOOD_PROVIDER,
    externalOrderId,
    externalDisplayId: firstString(order, [["order_index"]]),
    externalMerchantId: firstString(order, [["shop", "app_shop_id"]]),
    buyer: readBuyer(address),
    lines,
    ...money,
    refundedCents: centsAt(pick(order, "price"), "refund_price"),
    // 99Food states no commission on an order.
    commissionCents: null,
    deliveryDueAt: momentAt(order, "expected_arrived_eta"),
    placedAt: momentAt(order, "create_time") ?? new Date(),
    ...handover,
    ...readCodes(order, handover),
    needCutlery: readCutlery(order),
    note: readOrderNote(order),
    deliveryAddress: takeout ? null : readAddress(address, options.missingStreetNumber),
    ...(payments === undefined ? {} : { payments }),
  };
}
