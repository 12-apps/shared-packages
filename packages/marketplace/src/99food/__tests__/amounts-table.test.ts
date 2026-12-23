import { describe, expect, it } from "vitest";

import { normalizeNinetyNineFoodOrder } from "../normalize";
import { pickup, platformDelivery, storeDelivery } from "./order-bodies";

/**
 * Every pairing of the two amounts 99Food states, `real_pay_price` (R) and
 * `customer_need_paying_money` (N), for each delivery kind and pay channel.
 * The expected values are written by hand from the rule in the README ("What
 * is collected at the door"), never copied from the code's output.
 *
 * The order: 5000 of items, no fee, no discount (`items_discount` 0), and a
 * buyer who asks for change for 10000. `—` is a field that is not stated.
 */
type Amount = number | undefined;
/** Prepaid, pending, change. */
type Paid = [prepaid: number, pending: number, change: number | null];
interface Row {
  R: Amount;
  N: Amount;
  /** Store delivery and pickup: the total, then what is paid by cash, by any other channel at the door, and online. */
  total: number;
  cash: Paid;
  door: Paid;
  online: Paid;
  /** A 99Food delivery: the total, all of it prepaid. */
  platform: number;
}
const NOT: Amount = undefined;
const FOR = 10000;

const TABLE: Row[] = [
  // R not stated: a positive N is the total; else the parts, 5000, are.
  { R: NOT, N: NOT, total: 5000, cash: [0, 5000, FOR], door: [0, 5000, null], online: [5000, 0, null], platform: 5000 },
  { R: NOT, N: 0, total: 5000, cash: [5000, 0, null], door: [0, 5000, null], online: [5000, 0, null], platform: 5000 },
  { R: NOT, N: 1000, total: 1000, cash: [0, 1000, FOR], door: [0, 1000, null], online: [1000, 0, null], platform: 1000 },
  { R: NOT, N: 5000, total: 5000, cash: [0, 5000, FOR], door: [0, 5000, null], online: [5000, 0, null], platform: 5000 },
  { R: NOT, N: 5300, total: 5300, cash: [0, 5300, FOR], door: [0, 5300, null], online: [5300, 0, null], platform: 5300 },
  // R 0: a total of 0 unless N is above it. On a 99Food delivery it is not stated, so the parts are the total.
  { R: 0, N: NOT, total: 0, cash: [0, 0, null], door: [0, 0, null], online: [0, 0, null], platform: 5000 },
  { R: 0, N: 0, total: 0, cash: [0, 0, null], door: [0, 0, null], online: [0, 0, null], platform: 5000 },
  { R: 0, N: 1000, total: 1000, cash: [0, 1000, FOR], door: [0, 1000, null], online: [1000, 0, null], platform: 1000 },
  { R: 0, N: 5000, total: 5000, cash: [0, 5000, FOR], door: [0, 5000, null], online: [5000, 0, null], platform: 5000 },
  { R: 0, N: 5300, total: 5300, cash: [0, 5300, FOR], door: [0, 5300, null], online: [5300, 0, null], platform: 5300 },
  // R lower than the parts.
  { R: 4000, N: NOT, total: 4000, cash: [0, 4000, FOR], door: [0, 4000, null], online: [4000, 0, null], platform: 4000 },
  { R: 4000, N: 0, total: 4000, cash: [4000, 0, null], door: [0, 4000, null], online: [4000, 0, null], platform: 4000 },
  { R: 4000, N: 1000, total: 4000, cash: [3000, 1000, FOR], door: [3000, 1000, null], online: [4000, 0, null], platform: 4000 },
  { R: 4000, N: 4000, total: 4000, cash: [0, 4000, FOR], door: [0, 4000, null], online: [4000, 0, null], platform: 4000 },
  { R: 4000, N: 5000, total: 5000, cash: [0, 5000, FOR], door: [0, 5000, null], online: [5000, 0, null], platform: 5000 },
  { R: 4000, N: 5300, total: 5300, cash: [0, 5300, FOR], door: [0, 5300, null], online: [5300, 0, null], platform: 5300 },
  // R equal to the parts.
  { R: 5000, N: NOT, total: 5000, cash: [0, 5000, FOR], door: [0, 5000, null], online: [5000, 0, null], platform: 5000 },
  { R: 5000, N: 0, total: 5000, cash: [5000, 0, null], door: [0, 5000, null], online: [5000, 0, null], platform: 5000 },
  { R: 5000, N: 1000, total: 5000, cash: [4000, 1000, FOR], door: [4000, 1000, null], online: [5000, 0, null], platform: 5000 },
  { R: 5000, N: 5000, total: 5000, cash: [0, 5000, FOR], door: [0, 5000, null], online: [5000, 0, null], platform: 5000 },
  { R: 5000, N: 5300, total: 5300, cash: [0, 5300, FOR], door: [0, 5300, null], online: [5300, 0, null], platform: 5300 },
  // R higher than the parts.
  { R: 6000, N: NOT, total: 6000, cash: [0, 6000, FOR], door: [0, 6000, null], online: [6000, 0, null], platform: 6000 },
  { R: 6000, N: 0, total: 6000, cash: [6000, 0, null], door: [0, 6000, null], online: [6000, 0, null], platform: 6000 },
  { R: 6000, N: 1000, total: 6000, cash: [5000, 1000, FOR], door: [5000, 1000, null], online: [6000, 0, null], platform: 6000 },
  { R: 6000, N: 5000, total: 6000, cash: [1000, 5000, FOR], door: [1000, 5000, null], online: [6000, 0, null], platform: 6000 },
  { R: 6000, N: 5300, total: 6000, cash: [700, 5300, FOR], door: [700, 5300, null], online: [6000, 0, null], platform: 6000 },
  { R: 6000, N: 6000, total: 6000, cash: [0, 6000, FOR], door: [0, 6000, null], online: [6000, 0, null], platform: 6000 },
  { R: 6000, N: 6300, total: 6300, cash: [0, 6300, FOR], door: [0, 6300, null], online: [6300, 0, null], platform: 6300 },
];

const CHANNELS = [
  ["cash", 153, "cash"],
  ["card machine", 154, "door"],
  ["card machine, credit", 262, "door"],
  ["card machine, debit", 263, "door"],
  ["card machine, meal voucher", 264, "door"],
  ["unknown channel", 777, "door"],
  ["online", 150, "online"],
] as const;

/** Why the docs rule a cell out. It is still read, and never asks for more than is owed. */
const RULED_OUT = {
  store: ({ R, N }: Row) => (R === NOT || N === NOT ? " [ruled out by the docs: a store delivery's price requires both]" : ""),
  pickup: ({ R }: Row) => (R === NOT ? " [ruled out by the docs: every price that has real_pay_price requires it]" : ""),
  platform: ({ R, N }: Row) => (R !== NOT || N !== NOT ? " [ruled out by the docs: a 99Food delivery's price has neither]" : ""),
};
const BODIES = { store: storeDelivery, pickup, platform: platformDelivery };
const said = (amount: Amount) => amount ?? "—";

const CELLS = (["store", "pickup", "platform"] as const).flatMap((kind) =>
  CHANNELS.flatMap(([channelName, pay_channel, group]) =>
    TABLE.map((row) => {
      const total = kind === "platform" ? row.platform : row.total;
      const paid: Paid = kind === "platform" ? [row.platform, 0, null] : row[group];
      const name = `${kind}, ${channelName} (${pay_channel}), R ${said(row.R)}, N ${said(row.N)}${RULED_OUT[kind](row)}`;
      return [name, { kind, pay_channel, row, total, paid }] as const;
    }),
  ),
);

describe("the total, what is prepaid, what is pending and the change", () => {
  it.each(CELLS)("[guard] %s", (_name, { kind, pay_channel, row, total, paid: [prepaid, pending, change] }) => {
    const price = { order_price: 5000, items_discount: 0, real_pay_price: row.R, customer_need_paying_money: row.N };
    const order = normalizeNinetyNineFoodOrder(BODIES[kind]({ pay_channel, change_for: 10000, promotions: [], price }), { missingStreetNumber: "s/n" });
    const methods = order?.payments?.methods ?? [];
    expect({
      total: order?.totalCents,
      prepaid: order?.payments?.prepaidCents,
      pending: order?.payments?.pendingCents,
      change: methods.find((method) => method.changeForCents !== null)?.changeForCents ?? null,
    }).toEqual({ total, prepaid, pending, change });
    // The methods say the same as the two sums.
    const byMethods = (paidAlready: boolean) => methods.filter((method) => method.prepaid === paidAlready).reduce((sum, method) => sum + method.valueCents, 0);
    expect([byMethods(true), byMethods(false)]).toEqual([prepaid, pending]);
  });
});
