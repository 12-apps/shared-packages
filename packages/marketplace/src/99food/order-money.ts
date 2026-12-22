import { pick } from "../core/payload-read";
import type { NormalizedMarketplaceOrder, NormalizedOrderDiscount, NormalizedOrderFee } from "../core/types";
import { centsAt, codeAt, listAt } from "./order-read";

/**
 * What the buyer pays for a 99Food order, from its `price` and `promotions`.
 *
 * A total built here is exact: items + delivery + fees − discounts. A stated
 * one (`real_pay_price`, `customer_need_paying_money`) is kept as stated.
 *
 * Never read: `real_price` (what the store receives), `shop_paid_money` (what
 * the courier hands the store) and `logistics_cost`. They are payouts.
 */

/** The fees of `price` or `price.others_fees`, each kept under 99Food's own name. The tip is apart: see {@link readMoney}. */
const FEES = ["small_order_price", "service_price", "meal_top_up_price"] as const;
const TIP = "total_tip_money";

/**
 * The docs' `promo_type`s on the delivery: 3 free delivery, 12 delivery
 * coupon, 20 member, 30 shared courier. The delivery fee already has them taken off.
 */
const DELIVERY_PROMOTIONS: ReadonlySet<number | null> = new Set([3, 12, 20, 30]);
/** The ones on the items or the order. Any other type is one the docs do not list. */
const ITEM_PROMOTIONS: ReadonlySet<number | null> = new Set([1, 2, 4, 10, 11, 34, 100, 101]);

function feeOf(price: unknown, name: string): NormalizedOrderFee[] {
  const cents = centsAt(pick(price, "others_fees"), name) ?? centsAt(price, name) ?? 0;
  return cents > 0 ? [{ kind: name.toUpperCase(), cents }] : [];
}

const sum = (parts: readonly { cents: number }[]): number => parts.reduce((total, part) => total + part.cents, 0);

/** One promotion as its two payers' shares: the store's `shop_subside_price`, and 99Food's, which is the rest. */
function sharesOf(promotion: unknown): NormalizedOrderDiscount[] {
  const whole = centsAt(promotion, "promo_discount") ?? 0;
  const store = Math.min(centsAt(promotion, "shop_subside_price") ?? 0, whole);
  const shares: NormalizedOrderDiscount[] = [
    { cents: store, sponsor: "MERCHANT" },
    { cents: whole - store, sponsor: "MARKETPLACE" },
  ];
  return shares.filter((share) => share.cents > 0);
}

/**
 * What each payer surely paid of `room`, when the shares claim more: the part
 * the other payer's shares cannot cover. It does not depend on their order.
 */
function surelyPaid(shares: readonly NormalizedOrderDiscount[], room: number): NormalizedOrderDiscount[] {
  return (["MERCHANT", "MARKETPLACE"] as const).flatMap((sponsor) => {
    const cents = room - sum(shares.filter((share) => share.sponsor !== sponsor));
    return cents > 0 ? [{ cents, sponsor }] : [];
  });
}

/**
 * The discounts on the items, which add up to `items_discount` when it is
 * stated. When the promotions claim more, the types nobody listed go first:
 * they may be on the delivery, whose fee is already net. The part whose payer
 * is not known is `OTHER`. Undefined when the order states neither.
 */
function readDiscounts(order: unknown): NormalizedOrderDiscount[] | undefined {
  const stated = centsAt(pick(order, "price"), "items_discount");
  if (stated === null && !Array.isArray(pick(order, "promotions"))) return undefined;
  const typed = listAt(order, "promotions").map((promotion) => ({ type: codeAt(promotion, "promo_type"), shares: sharesOf(promotion) }));
  const listed = typed.filter(({ type }) => ITEM_PROMOTIONS.has(type)).flatMap(({ shares }) => shares);
  const unlisted = typed.filter(({ type }) => !ITEM_PROMOTIONS.has(type) && !DELIVERY_PROMOTIONS.has(type)).flatMap(({ shares }) => shares);
  const claimed = [...listed, ...unlisted];
  if (stated === null || sum(claimed) === stated) return claimed;
  const known = sum(claimed) < stated ? claimed : sum(listed) <= stated ? listed : surelyPaid(listed, stated);
  const unexplained = stated - sum(known);
  return unexplained > 0 ? [...known, { cents: unexplained, sponsor: "OTHER" }] : known;
}

/** The delivery fee after its promotions. Null when the order states none: a 99Food delivery usually does not. */
function readDeliveryFee(price: unknown): number | null {
  const charged = centsAt(price, "delivery_price");
  if (charged !== null) return charged;
  const original = centsAt(price, "store_charged_delivery_price");
  return original === null ? null : Math.max(0, original - (centsAt(price, "delivery_discount") ?? 0));
}

/**
 * The order's total, when stated: `real_pay_price`. That one leaves the tip
 * out, and `customer_need_paying_money`, the amount still to pay, may hold it:
 * the greater of the two is the total. With no `real_pay_price` the amount to
 * pay stands for it (the homologation page takes either as the total), unless
 * it is 0: nothing to pay is not a total of 0.
 *
 * A total of 0 is one, except on a 99Food delivery whose price carries
 * `items_discount`: that price has no total in the docs (Price Model 1), while
 * the legacy one (Model 3) has.
 */
function statedTotal(price: unknown, deliveredByPlatform: boolean): number | null {
  const paid = centsAt(price, "real_pay_price");
  const toPay = centsAt(price, "customer_need_paying_money") ?? 0;
  if (paid === null) return toPay || null;
  const total = Math.max(paid, toPay);
  const hasNoTotal = deliveredByPlatform && centsAt(price, "items_discount") !== null;
  return total === 0 && hasNoTotal ? null : total;
}

type Money = Pick<NormalizedMarketplaceOrder, "totalCents" | "subtotalCents" | "deliveryFeeCents" | "additionalFees" | "discounts">;

/** The order's money. `lineSumCents` stands in for an `order_price` that is not stated. */
export function readMoney(order: unknown, facts: { lineSumCents: number; deliveredByPlatform: boolean }): Money {
  const price = pick(order, "price");
  const subtotalCents = centsAt(price, "order_price");
  const deliveryFeeCents = readDeliveryFee(price);
  const discounts = readDiscounts(order);
  const fees = FEES.flatMap((name) => feeOf(price, name));
  const tip = feeOf(price, TIP);

  const itemsCents = Math.max(0, (subtotalCents ?? facts.lineSumCents) - sum(discounts ?? []));
  const withTip = itemsCents + (deliveryFeeCents ?? 0) + sum(fees) + sum(tip);
  const totalCents = statedTotal(price, facts.deliveredByPlatform) ?? withTip;
  return {
    totalCents,
    subtotalCents,
    deliveryFeeCents,
    // Fees are inside the total, so a tip the total leaves out is not one of them.
    additionalFees: totalCents >= withTip ? [...fees, ...tip] : fees,
    ...(discounts === undefined ? {} : { discounts }),
  };
}
